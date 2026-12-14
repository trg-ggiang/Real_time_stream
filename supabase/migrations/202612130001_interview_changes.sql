begin;
alter table public.interview_slots add column change_request text
 check (change_request is null or (application is not null and length(btrim(change_request)) between 1 and 500));

create or replace function public.interview_schedule(p_actor uuid, p_id uuid, p_club uuid,
 p_action text, p_input jsonb) returns jsonb
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
 app recruitment_applications;
 dept uuid;
 campaign uuid;
 allowed uuid[];
 t timestamptz;
 first_at timestamptz;
 until_at timestamptz;
 minutes int;
 total int;
 finish timestamptz;
 s interview_slots;
 pair record;
 mid uuid;
 sid uuid;
 aid uuid;
 destination uuid;
begin
 if p_club is null then
   select * into app from recruitment_applications where application_id=p_id
     and applicant_id=p_actor and status in ('submitted','interviewing');
   if not found or p_action not in ('read','request') then raise insufficient_privilege; end if;
   campaign:=app.campaign_id;
   allowed:=array[app.recruitment_department_id];
   aid:=p_id;
 else
   campaign:=p_id;
   select array_agg(distinct d.recruitment_department_id) into allowed
   from recruitment_departments d join recruitment_campaigns c using(campaign_id)
   join club_memberships m on m.club_id=c.club_id and m.user_id=p_actor and m.status='active'
   where c.campaign_id=campaign and c.club_id=p_club and
    (m.role='chairperson' or (m.role='head' and m.department_id=d.department_id));
   if allowed is null or p_action not in ('read','add','cancel','replace','move','decline','assign') then raise insufficient_privilege; end if;
 end if;
 if p_action <> 'read' then
   -- Serialize changes even when a person interviews for one club and applies to another.
   perform pg_advisory_xact_lock(hashtextextended('clubspace.interview.write',0));
   perform 1 from recruitment_campaigns where campaign_id=campaign and deleted_at is null
     and status in ('open','closed') for share;
   if not found then raise serialization_failure; end if;
 end if;
 if p_action='add' then
   dept:=(p_input->>'department')::uuid;
   if dept is null or not (dept=any(allowed)) then raise insufficient_privilege; end if;
   first_at:=(p_input->>'start')::timestamptz;
   until_at:=(p_input->>'end')::timestamptz;
   minutes:=(p_input->>'duration')::int;
   if first_at is null or until_at is null or minutes is null or minutes not in (10,15,20,25,30,45,60)
    or first_at<=now() or until_at<=first_at or date_trunc('minute',first_at)<>first_at
    or date_trunc('minute',until_at)<>until_at
    or (first_at at time zone 'Asia/Ho_Chi_Minh')::date<>(until_at at time zone 'Asia/Ho_Chi_Minh')::date
    then raise invalid_parameter_value; end if;
   total:=floor(extract(epoch from (until_at-first_at))/(minutes*60));
   if total not between 1 and 24 then raise invalid_parameter_value; end if;
   for i in 0..total-1 loop
     t:=first_at+make_interval(mins=>minutes*i);
     finish:=t+make_interval(mins=>minutes);
     delete from interview_slots where host=p_actor and starts<finish and ends>t and application is null
       and id not in (select id from available_interview_slots);
     if exists(select from interview_slots where p_actor in (host,candidate) and starts<finish and ends>t)
       then raise serialization_failure; end if;
     insert into interview_slots(department,host,starts,ends) values(dept,p_actor,t,finish);
   end loop;
 elsif p_action='request' then
   if nullif(btrim(p_input->>'reason'),'') is null then raise serialization_failure; end if;
   update interview_slots x set change_request=btrim(p_input->>'reason')
    where x.application=aid and x.candidate=p_actor and x.starts>clock_timestamp()
      and x.session_id=(p_input->>'session')::uuid and x.change_request is null
      and exists(select from meeting_sessions ms where ms.session_id=x.session_id and ms.status='scheduled')
      and exists(select from recruitment_applications a where a.application_id=aid and a.status in ('submitted','interviewing'));
   if not found then raise serialization_failure; end if;
 elsif p_action in ('cancel','replace','move','decline') then
   select * into s from interview_slots where id=(p_input->>'slot')::uuid
     and department=any(allowed) and host=p_actor and starts>clock_timestamp()
     and session_id is not distinct from (p_input->>'session')::uuid for update;
   if not found then raise serialization_failure; end if;
   if p_action='decline' then
     if s.change_request is null then raise serialization_failure; end if;
     update interview_slots set change_request=null where id=s.id;
     return jsonb_build_object('ok',true);
   end if;
   if p_action='move' then
     destination:=(p_input->>'destination')::uuid;
     if s.application is null or not exists(select from available_interview_slots x
        where x.id=destination and x.host=p_actor and x.department=s.department) then raise serialization_failure; end if;
   end if;
   if s.session_id is not null then
     update meeting_sessions set status='ended',ended_at=clock_timestamp()
       where session_id=s.session_id and status='scheduled' returning meeting_id into mid;
     if not found then raise serialization_failure; end if;
     update meeting_members set removed_at=clock_timestamp() where meeting_id=mid and user_id=s.candidate;
   end if;
   if p_action='cancel' then
     delete from interview_slots where id=s.id;
     return jsonb_build_object('ok',true);
   end if;
   update interview_slots set application=null,candidate=null,session_id=null,change_request=null where id=s.id;
   p_input:=jsonb_build_array(jsonb_build_object('slot',coalesce(destination,s.id),
    'applicant',case when p_action='move' then s.application else (p_input->>'applicant')::uuid end));
 end if;
 if p_action in ('assign','replace','move') then
   for pair in select * from jsonb_to_recordset(p_input) as r(slot uuid, applicant uuid) loop
     select * into s from interview_slots where id=pair.slot and department=any(allowed)
       and application is null and starts>clock_timestamp() for update;
     if not found then raise serialization_failure; end if;
     select * into app from recruitment_applications a where a.application_id=pair.applicant
       and a.recruitment_department_id=s.department and a.campaign_id=campaign
       and a.status in ('submitted','interviewing') for update;
     if not found or app.applicant_id=s.host
       or exists(select from interview_slots b where b.application=pair.applicant
         or (b.starts<s.ends and b.ends>s.starts and app.applicant_id in (b.host,b.candidate)))
       then raise serialization_failure; end if;
     if not exists(select from club_memberships h where h.user_id=s.host and h.club_id=p_club
       and h.status='active' and (h.role='chairperson' or (h.role='head' and h.department_id=
       (select department_id from recruitment_departments where recruitment_department_id=s.department))))
       then raise serialization_failure; end if;
     mid:=gen_random_uuid();
     sid:=gen_random_uuid();
     insert into meetings(meeting_id,created_by,meeting_code,title,waiting_room_enabled,allow_early_join)
       values(mid,s.host,upper(left(replace(mid::text,'-',''),10)),'Phỏng vấn CLB',true,false);
     insert into meeting_members(meeting_id,user_id,role,admission_status,admitted_at,invited_at)
       values(mid,s.host,'host','admitted',now(),null),(mid,app.applicant_id,'participant','admitted',now(),now());
     insert into meeting_sessions(session_id,meeting_id,livekit_room_name,status,scheduled_start_at,scheduled_end_at)
       values(sid,mid,'session-'||sid,'scheduled',s.starts,s.ends);
     update interview_slots set application=pair.applicant,candidate=app.applicant_id,session_id=sid where id=s.id;
   end loop;
 end if;
 if p_action<>'read' then return jsonb_build_object('ok',true); end if;

 return jsonb_build_object(
 'version',2, 'departments',(select jsonb_agg(jsonb_build_object('id',d.recruitment_department_id,'name',cd.name) order by cd.name)
   from recruitment_departments d join club_departments cd using(department_id) where d.recruitment_department_id=any(allowed)),
 'slots',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'department',x.department,'starts',x.starts,'ends',x.ends,
   'mine',x.host=p_actor,'host',u.display_name,'booked',x.application is not null,
   'name',a.profile_snapshot->>'full_name','request',x.change_request,'editable',x.host=p_actor and x.starts>now() and (x.application is null or ms.status='scheduled'),'requestable',x.starts>now() and ms.status='scheduled',
   'code',case when p_actor in (x.host,x.candidate) then m.meeting_code end,
   'session',case when p_actor in (x.host,x.candidate) then x.session_id end) order by x.starts,x.id)
   from interview_slots x join users u on u.user_id=x.host
   left join recruitment_applications a on a.application_id=x.application
   left join meeting_sessions ms on ms.session_id=x.session_id left join meetings m on m.meeting_id=ms.meeting_id
   where x.department=any(allowed) and (x.application is not null or x.id in (select id from available_interview_slots))
    and (aid is null or x.application=aid)),'[]'::jsonb),
 'pending',case when aid is null then coalesce((select jsonb_agg(jsonb_build_object(
   'applicant',a.application_id,'department',a.recruitment_department_id,'name',a.profile_snapshot->>'full_name',
   'options',array(select x.id from available_interview_slots x
     where x.host<>a.applicant_id and x.application is null and x.starts>now()
       and x.department=a.recruitment_department_id and not exists(
        select from interview_slots b where b.starts<x.ends and b.ends>x.starts and a.applicant_id in (b.host,b.candidate))
     order by x.starts,x.id)) order by a.submitted_at,a.application_id)
   from recruitment_applications a where a.recruitment_department_id=any(allowed)
    and a.status in ('submitted','interviewing') and not exists(
      select from interview_slots b where b.application=a.application_id)),'[]'::jsonb) end);
end $$;
revoke all on function public.interview_schedule(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.interview_schedule(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
