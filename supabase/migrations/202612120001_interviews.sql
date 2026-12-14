begin;
create table public.interview_slots (
 id uuid primary key default gen_random_uuid(),
 department uuid not null references public.recruitment_departments(recruitment_department_id),
 host uuid not null references public.users(user_id),
 starts timestamptz not null check (mod(extract(epoch from starts),1200)=0),
 application uuid unique references public.recruitment_applications(application_id),
 candidate uuid references public.users(user_id),
 session_id uuid unique references public.meeting_sessions(session_id),
 check ((application is null) = (candidate is null) and (application is null) = (session_id is null)),
 unique(host, starts), unique(candidate, starts)
);
create index interview_department_time on public.interview_slots(department,starts);
create table public.interview_choices (
 application uuid references public.recruitment_applications(application_id) on delete cascade,
 slot uuid references public.interview_slots(id) on delete cascade,
 primary key(application,slot)
);
create index interview_choices_slot on public.interview_choices(slot);
alter table public.interview_slots enable row level security;
alter table public.interview_choices enable row level security;
revoke all on public.interview_slots, public.interview_choices from public, anon, authenticated;
grant select,insert,update,delete on public.interview_slots, public.interview_choices to service_role;

-- Exclude unbooked availability left by a former reviewer.
create view public.available_interview_slots with (security_invoker=true) as
 select x.* from public.interview_slots x
 join public.recruitment_departments d on d.recruitment_department_id=x.department
 join public.recruitment_campaigns c on c.campaign_id=d.campaign_id
 where x.application is null and x.starts>now() and c.deleted_at is null
 and c.status in ('open','closed') and exists(
   select from public.club_memberships h where h.user_id=x.host and h.club_id=c.club_id
   and h.status='active' and (h.role='chairperson' or (h.role='head' and h.department_id=d.department_id)));
revoke all on public.available_interview_slots from public,anon,authenticated;
grant select on public.available_interview_slots to service_role;

-- A slot is an interviewer's availability. Only the assigned pair gets a room link.
create function public.interview_schedule(p_actor uuid, p_id uuid, p_club uuid,
 p_action text, p_input jsonb) returns jsonb
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
 app recruitment_applications;
 dept uuid;
 campaign uuid;
 allowed uuid[];
 t timestamptz;
 s interview_slots;
 pair record;
 mid uuid;
 sid uuid;
 aid uuid;
begin
 if p_club is null then
   select * into app from recruitment_applications where application_id=p_id
     and applicant_id=p_actor and status in ('submitted','interviewing');
   if not found or p_action not in ('read','choose') then raise insufficient_privilege; end if;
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
   if allowed is null or p_action not in ('read','add','remove','assign') then raise insufficient_privilege; end if;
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
   for i in 0..(p_input->>'count')::int-1 loop
     t:=(p_input->>'start')::timestamptz + interval '20 minutes'*i;
     delete from interview_slots where host=p_actor and starts=t and application is null
       and id not in (select id from available_interview_slots);
     if t<=now() or exists(select from interview_slots where candidate=p_actor and starts=t)
       then raise serialization_failure; end if;
     insert into interview_slots(department,host,starts) values(dept,p_actor,t);
   end loop;
 elsif p_action='remove' then
   delete from interview_slots where id=(p_input->>'slot')::uuid and department=any(allowed)
     and host=p_actor and application is null;
   if not found then raise serialization_failure; end if;
 elsif p_action='choose' then
   perform 1 from recruitment_applications where application_id=aid and status in ('submitted','interviewing') for update;
   if not found or exists(select from interview_slots where application=aid) then raise serialization_failure; end if;
   delete from interview_choices where application=aid;
   insert into interview_choices(application,slot)
   select aid,x.id from available_interview_slots x where x.department=any(allowed) and x.starts>now()
    and x.application is null and p_input->'slots' ? x.id::text
    and not exists(select from interview_slots b where b.starts=x.starts and p_actor in (b.host,b.candidate));
   if (select count(*) from interview_choices where application=aid)<>jsonb_array_length(p_input->'slots')
     then raise serialization_failure; end if;
 elsif p_action='assign' then
   for pair in select * from jsonb_to_recordset(p_input) as r(slot uuid, applicant uuid) loop
     select * into s from interview_slots where id=pair.slot and department=any(allowed)
       and application is null and starts>clock_timestamp() for update;
     if not found then raise serialization_failure; end if;
     select * into app from recruitment_applications a where a.application_id=pair.applicant
       and a.recruitment_department_id=s.department and a.campaign_id=campaign
       and a.status in ('submitted','interviewing') for update;
     if not found or not exists(select from interview_choices where application=pair.applicant and slot=s.id)
       or exists(select from interview_slots b where b.application=pair.applicant
         or (b.starts=s.starts and app.applicant_id in (b.host,b.candidate)))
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
       values(sid,mid,'session-'||sid,'scheduled',s.starts,s.starts+interval '20 minutes');
     update interview_slots set application=pair.applicant,candidate=app.applicant_id,session_id=sid where id=s.id;
   end loop;
 end if;
 if p_action<>'read' then return jsonb_build_object('ok',true); end if;

 return jsonb_build_object(
 'departments',(select jsonb_agg(jsonb_build_object('id',d.recruitment_department_id,'name',cd.name) order by cd.name)
   from recruitment_departments d join club_departments cd using(department_id) where d.recruitment_department_id=any(allowed)),
 'slots',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'department',x.department,'starts',x.starts,
   'mine',x.host=p_actor,'host',u.display_name,'booked',x.application is not null,
   'name',a.profile_snapshot->>'full_name','chosen',exists(select from interview_choices where slot=x.id and application=aid),
   'code',case when p_actor in (x.host,x.candidate) then m.meeting_code end,
   'session',case when p_actor in (x.host,x.candidate) then x.session_id end) order by x.starts,x.id)
   from interview_slots x join users u on u.user_id=x.host
   left join recruitment_applications a on a.application_id=x.application
   left join meeting_sessions ms on ms.session_id=x.session_id left join meetings m on m.meeting_id=ms.meeting_id
   where x.department=any(allowed) and (x.application is not null or x.id in (select id from available_interview_slots))
    and (aid is null or x.application=aid or (x.application is null and not exists(
      select from interview_slots b where b.starts=x.starts and p_actor in (b.host,b.candidate))))),'[]'::jsonb),
 'pending',case when aid is null then coalesce((select jsonb_agg(jsonb_build_object(
   'applicant',a.application_id,'department',a.recruitment_department_id,'name',a.profile_snapshot->>'full_name',
   'options',array(select x.id from interview_choices ch join available_interview_slots x on x.id=ch.slot
     where ch.application=a.application_id and x.application is null and x.starts>now()
       and x.department=a.recruitment_department_id and not exists(
        select from interview_slots b where b.starts=x.starts and a.applicant_id in (b.host,b.candidate))
     order by x.starts,x.id)) order by a.submitted_at,a.application_id)
   from recruitment_applications a where a.recruitment_department_id=any(allowed)
    and a.status in ('submitted','interviewing') and not exists(
      select from interview_slots b where b.application=a.application_id)),'[]'::jsonb) end);
end $$;
revoke all on function public.interview_schedule(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.interview_schedule(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
