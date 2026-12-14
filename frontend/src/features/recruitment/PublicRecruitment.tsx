import { ArrowRight } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { CalendarBlank } from "@phosphor-icons/react/dist/csr/CalendarBlank";
import { PeriodToolbar } from "../discovery/components/PeriodToolbar";
import { ContentImage } from "../discovery/components/PublicContent";
import "../discovery/pages/club-directory.css";
import { PersonalListControls } from "../personal/components/PersonalListControls";
import { clubDisplayName } from "../../shared/lib/club-display";
import { activityTitle } from "../../shared/lib/content-format";
import { Interviews } from './Interviews';
import { useEffect,useRef,useState,type FormEvent } from 'react';
import { Link,useNavigate,useParams,useLocation,useSearchParams } from 'react-router-dom';
import { AccountApiError } from '../../shared/api/account-http';
import { authFormHref } from '../auth/redirect';
import { AnswerSummary,Markdown,QuestionFields } from './RecruitmentForm';
import { ApplicationReadout,Pager,State } from './WorkspaceRecruitment';
import { dateLabel,prefill,profileLabels,questionKey,statusLabel,useRecruitment,useWrite,write,type Application,type ApplicationDetail,type Campaign,type Context,type Detail,type FileItem,type Page } from './recruitment-api';
import './recruitment.css';
import { PersonalEmpty } from "../personal/components/PersonalState";
import { FileText } from '@phosphor-icons/react/dist/csr/FileText';
export function RecruitmentPublicList(){
 const [params,setParams]=useSearchParams();
 const page=Math.max(1,Number(params.get('page'))||1);
 const clubId=params.get('club_id');
 const periods = {open:"Đang tuyển", upcoming:"Sắp mở", ended:"Đã kết thúc"};
 const requested = params.get("period");
 const period = requested === "upcoming" || requested === "ended" ? requested : "open";
 const search = params.get("q") || "";
 const query = new URLSearchParams({page:String(page),limit:"12",period});
 if(clubId) query.set("club_id",clubId);
 if(search) query.set("q",search);
 const s=useRecruitment<Page<Campaign>>(`recruitments?${query}`);
 function update(key:string,value:string){
   const next = new URLSearchParams(params);
   if(value) next.set(key,value);
   else next.delete(key);
   next.delete("page");
   setParams(next);
 }
 return <section className="dc-container dc-list-page club-directory public-campaigns">
   <nav className="round-back">
     <Link className="dc-back" to="/">← Khám phá</Link>
     {clubId && <Link className="dc-back" to={`/clubs/${encodeURIComponent(clubId)}`}>Về trang CLB</Link>}
   </nav>
   <PeriodToolbar title="Tuyển thành viên" label="Tìm theo tên đợt tuyển"
     query={search} period={period} periods={periods} onChange={update} />
   {s.error ? <State {...s}/> : !s.data ? <div className="round-loading" role="status" aria-label="Đang tải đợt tuyển"/> :
   !s.data.items.length ? <div className="round-empty" role="status">
     <CalendarBlank size={42} aria-hidden/>
     <p>{search ? "Không tìm thấy đợt tuyển phù hợp." : period==="open" ? "Hiện chưa có đợt tuyển nào đang nhận đơn." : period==="upcoming" ? "Chưa có đợt tuyển nào sắp mở." : "Chưa có đợt tuyển nào kết thúc."}</p>
     {search && <button onClick={()=>update("q","")}>Xóa tìm kiếm</button>}
   </div> : <div className="round-list">
     {s.data.items.map((c,index)=><article key={c.campaign_id}>
       <ContentImage src={c.cover_url} alt="" eager={index===0}/>
       <div className="round-info">
         <span>{clubDisplayName(c.club_id,c.club_name)}</span>
         <h2>{activityTitle(c.title,c.club_name || "")}</h2>
         {c.summary && <p>{c.summary}</p>}
         <dl>
           <RoundDate label="Mở đơn" value={c.application_opens_at}/>
           <RoundDate label="Hạn nộp" value={c.application_closes_at}/>
         </dl>
       </div>
       <Link className="round-link" to={`/recruitments/${c.campaign_id}`} aria-label={`Xem đợt tuyển: ${clubDisplayName(c.club_id,c.club_name)} ${activityTitle(c.title,c.club_name)}`}>
         Xem đợt tuyển <ArrowRight size={18} aria-hidden/>
       </Link>
     </article>)}
   </div>}
   {s.data && (page>1||s.data.hasMore)&&<Pager page={page} more={s.data.hasMore} onPage={n=>setParams({...Object.fromEntries(params),page:String(n)})} />}
 </section>;
}

const roundDate = new Intl.DateTimeFormat("vi-VN",{
 day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Ho_Chi_Minh"
});
function RoundDate({label,value}:{label:string;value:string}){
 return <div><dt>{label}</dt><dd><time dateTime={value}>{roundDate.format(new Date(value))}</time></dd></div>;
}
export function RecruitmentPublicDetail({token,id:explicitId}:{token?:string;id?:string}){const {campaignId=''}=useParams(),id=explicitId||campaignId,s=useRecruitment<Detail>(`recruitments/${id}`);if(!s.data)return <div className="recruit dc-container dc-detail-page"><State {...s} /></div>;const {item:c,departments}=s.data,apply=`/recruitments/${id}/apply`;return <article className="recruit dc-container dc-detail-page recruit-public-detail"><Link className="recruit-back" to="/activities">← Các hoạt động</Link><header className="recruit-detail-hero"><div className="recruit-detail-meta"><p><Link to={`/clubs/${c.club_id}`}>{clubDisplayName(c.club_id,c.club_name)||'Câu lạc bộ'}</Link></p><span className="recruit-badge" data-status={c.status}>{statusLabel(c.status)}</span></div><h1>{activityTitle(c.title, c.club_name)}</h1><p>{c.summary}</p></header>{c.cover_url&&<img className="recruit-cover" src={c.cover_url} alt="Ảnh bìa đợt tuyển" />}<div className="recruit-detail-grid"><div><Markdown text={c.description} /><h2>Các ban đang tuyển</h2>{departments.map(d=><section className="recruit-panel" key={d.recruitment_department_id}><h3>{d.club_departments?.name}</h3><Markdown text={d.description} /><p>{d.questions.length} câu hỏi ứng tuyển</p></section>)}</div><aside className="recruit-panel recruit-application-card"><h2>Thông tin ứng tuyển</h2><p>Bắt đầu: {dateLabel(c.application_opens_at)}</p><p>Kết thúc: {dateLabel(c.application_closes_at)}</p>{c.accepting_applications&&departments.length?token?<Link className="recruit-primary" to={apply}>Ứng tuyển vào CLB</Link>:<a className="recruit-primary" href={authFormHref('login',apply)}>Đăng nhập để ứng tuyển</a>:<p>{departments.length?'Đợt tuyển hiện chưa nhận đơn hoặc đã đóng.':'Hiện chưa có ban nhận đơn.'}</p>}<p className="recruit-muted">Mỗi sinh viên gửi một đơn cho một ban trong đợt tuyển. Thành viên CLB không cần ứng tuyển lại.</p></aside></div></article>;}
export function RecruitmentApply({token}:{token?:string}){const loc=useLocation();return token?<LoadApplication key={`${token}:${loc.pathname}`} token={token} />:<div className="recruit dc-container dc-detail-page"><h1>Ứng tuyển thành viên</h1><a className="recruit-primary" href={authFormHref('login',loc.pathname)}>Đăng nhập và hoàn thiện hồ sơ</a></div>;}
function LoadApplication({token}:{token:string}){const {campaignId=''}=useParams(),s=useRecruitment<Context>(`recruitments/${campaignId}/application-context`,token);return s.data?<ApplyForm context={s.data} token={token} reload={s.retry} />:<div className="recruit dc-container dc-detail-page"><State {...s} /></div>;}
function ApplyForm({context:ctx,token,reload}:{context:Context;token:string;reload:()=>void}){
 const [department,setDepartment]=useState(''),[values,setValues]=useState<Record<string,unknown>>({}),[files,setFiles]=useState<FileItem[]>([]),[errors,setErrors]=useState<Record<string,string>>({}),[review,setReview]=useState(false),[agree,setAgree]=useState(false),[uploading,setUploading]=useState(0),[expired,setExpired]=useState(false),[changed,setChanged]=useState(false),[serverError,setServerError]=useState('');const mutation=useWrite(),navigate=useNavigate(),sending=useRef(false),heading=useRef<HTMLHeadingElement>(null),d=ctx.departments.find(d=>d.recruitment_department_id===department),questions=d?.questions||[];
 useEffect(()=>{heading.current?.focus();},[review]);
 useEffect(()=>{const check=()=>setExpired(Date.now()>=Date.parse(ctx.item.application_closes_at));check();const timer=setInterval(check,1000);return()=>clearInterval(timer);},[ctx.item.application_closes_at]);
 if(!ctx.can_apply||expired)return <section className="recruit dc-container dc-detail-page"><h1>{activityTitle(ctx.item.title,ctx.item.club_name)}</h1><p>{ctx.application?'Bạn đã nộp đơn cho đợt tuyển này.':ctx.reason==='ALREADY_MEMBER'?'Bạn đã là thành viên CLB này.':ctx.reason==='NO_ACTIVE_DEPARTMENT'?'Hiện chưa có ban nhận đơn.':'Đợt tuyển chưa mở hoặc đã hết hạn.'}</p>{ctx.application&&<Link to={`/me/recruitment-applications/${ctx.application.application_id}`}>Xem đơn của tôi →</Link>}<p><Link to={`/recruitments/${ctx.item.campaign_id}`}>Thông tin đợt tuyển</Link></p></section>;
 function preview(e:FormEvent){e.preventDefault();const invalid:Record<string,string>={};for(const q of questions){const v=values[questionKey(q)];if(q.is_required&&(v==null||typeof v==='string'&&!v.trim()||Array.isArray(v)&&!v.length))invalid[questionKey(q)]='Vui lòng trả lời câu hỏi này.';}setErrors(invalid);if(!Object.keys(invalid).length){setReview(true);setAgree(false);setServerError('');}else{const form=e.currentTarget as HTMLFormElement;requestAnimationFrame(()=>form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());}}
 async function submit(e:FormEvent){e.preventDefault();if(!agree||!d||!d.current_form_version_id||uploading||changed||sending.current)return;sending.current=true;setServerError('');await mutation.run(async()=>{try{const r=await write<{item:Application}>(token,`recruitments/${ctx.item.campaign_id}/applications`,{recruitment_department_id:department,form_version_id:d.current_form_version_id,answers:questions.map(q=>({question_id:q.question_id,value:values[questionKey(q)]??null}))});navigate(`/me/recruitment-applications/${r.item.application_id}`,{replace:true});}catch(e){if(e instanceof AccountApiError&&e.fields){setErrors(e.fields);setReview(false);}if(e instanceof AccountApiError&&e.code==='FORM_CHANGED')setChanged(true);setServerError(e instanceof Error?e.message:'Chưa gửi được đơn.');throw e;}});sending.current=false;}
 return <section className="recruit recruit-apply dc-container dc-detail-page">
 <Link className="recruit-back" to={`/recruitments/${ctx.item.campaign_id}`}>← Thông tin đợt tuyển</Link>
 <header className="recruit-page-heading"><p>{clubDisplayName(ctx.item.club_id,ctx.item.club_name)}</p><h1 ref={heading} tabIndex={-1}>{review?'Xem lại đơn ứng tuyển':activityTitle(ctx.item.title,ctx.item.club_name)}</h1></header>
 <ol className="recruit-steps" aria-label="Tiến độ ứng tuyển">
  <li aria-current={!review?'step':undefined}><span aria-hidden="true">1</span> Điền đơn</li>
  <li aria-current={review?'step':undefined}><span aria-hidden="true">2</span> Kiểm tra và nộp</li>
 </ol>
 <div className="recruit-apply-layout"><div className="recruit-apply-main">
 {!review?<form onSubmit={preview}><section className="recruit-panel recruit-position"><h2>Ban ứng tuyển</h2><label>Chọn ban ứng tuyển<select required disabled={uploading>0||changed||mutation.busy} value={department} onChange={e=>{const next=ctx.departments.find(d=>d.recruitment_department_id===e.target.value);setDepartment(e.target.value);setValues(prefill(next?.questions||[],ctx.profile));setErrors({});setFiles([]);}}><option value="">Chọn một ban</option>{ctx.departments.map(d=><option key={d.recruitment_department_id} value={d.recruitment_department_id}>{d.club_departments?.name}</option>)}</select></label>{d&&<Markdown text={d.description} />}</section>{d&&<section aria-labelledby="apply-questions"><h2 id="apply-questions">Câu hỏi ứng tuyển</h2><QuestionFields questions={questions} values={values} errors={errors} token={token} campaign={ctx.item.campaign_id} files={files} onFiles={setFiles} disabled={changed||mutation.busy} onUpload={busy=>setUploading(n=>n+(busy?1:-1))} onChange={(id,value)=>setValues(old=>({...old,[id]:value}))} /></section>}<div className="recruit-form-actions"><button className="recruit-primary" disabled={!d||uploading>0||changed}>Xem lại đơn →</button></div></form>
 :<form onSubmit={submit} className="recruit-panel"><h2>{d?.club_departments?.name}</h2><AnswerSummary questions={questions} values={values} /><ul>{files.filter(f=>Object.values(values).some(v=>Array.isArray(v)&&v.includes(f.file_id))).map(f=><li key={f.file_id}>{f.file_name}</li>)}</ul><label className="recruit-choice"><input type="checkbox" checked={agree} disabled={mutation.busy} onChange={e=>setAgree(e.target.checked)} /><span>Tôi xác nhận thông tin và đồng ý gửi đơn ứng tuyển cho CLB.</span></label><div className="recruit-actions"><button type="button" disabled={mutation.busy} onClick={()=>setReview(false)}>← Chỉnh sửa</button><button className="recruit-primary" disabled={!agree||mutation.busy||changed}>{mutation.busy?'Đang gửi…':'Xác nhận nộp đơn'}</button></div></form>}
 {(serverError||mutation.error)&&<p className="recruit-error" role="alert">{serverError||mutation.error} <button disabled={mutation.busy} onClick={reload}>Tải lại trạng thái và biểu mẫu</button></p>}
 </div><aside className="recruit-panel recruit-apply-context" aria-label="Thông tin về đơn">
  <h2>Thông tin nộp đơn</h2>
  <dl className="recruit-application-meta"><div><dt>Hạn nhận đơn</dt><dd>{dateLabel(ctx.item.application_closes_at)}</dd></div>
  <div><dt>Họ tên</dt><dd>{ctx.profile.full_name||'Chưa cập nhật'}</dd></div></dl>
  <details open={review || undefined}><summary>Hồ sơ sinh viên</summary>
   <dl className="recruit-answers">{Object.entries(profileLabels).filter(([key])=>key!=='full_name').map(([key,label])=><div key={key}><dt>{label}</dt><dd>{ctx.profile[key]||'Chưa cập nhật'}</dd></div>)}</dl>
   <Link to="/me/profile">Cập nhật hồ sơ</Link>
  </details>
 </aside></div>
 </section>;
}
export function MyRecruitmentApplications({token}:{token:string}){
 const [p,setP] = useSearchParams();
 const page = Math.max(1,Number(p.get('page'))||1);
 const [view,setView] = useState<"list" | "calendar">("list");
 const labels = {all:"Tất cả", submitted:"Chờ duyệt", accepted:"Đã duyệt", rejected:"Từ chối"};
 type Tab = keyof typeof labels;
 const requested = p.get("status");
 const tab: Tab = requested === "submitted" || requested === "accepted" || requested === "rejected" ? requested : "all";
 const s = useRecruitment<Page<Application> & {counts?: Record<Tab,number>}>(
   `me/recruitment-applications?page=${page}&status=${tab}`,token);
 const tabs = (Object.keys(labels) as Tab[]).map((id): [Tab,string,number|string] =>
   [id,labels[id],s.data?.counts?.[id] ?? (s.data ? s.data.items.filter(a => id === "all" || a.status === id || (id === "submitted" && a.status === "interviewing")).length : "…")]);
 return <section className="ps-activities-page ps-applications">
  <PersonalListControls subject="đơn ứng tuyển" view={view} setView={setView} tabs={tabs} tab={tab}
    setTab={status => setP({status})} />
  <State {...s} />{s.data&&<>
   {s.data.items.length ? <div className={view === "calendar" ? "ps-activity-list is-calendar" : "ps-activity-list"}>{s.data.items.map(a=><article className="ps-activity-item" key={a.application_id}>
    <span className="ps-application-icon" aria-hidden="true">{view === "calendar" && a.submitted_at
      ? new Date(a.submitted_at).toLocaleDateString("vi-VN",{day:"2-digit",month:"2-digit",timeZone:"Asia/Ho_Chi_Minh"})
      : <FileText size={30} />}</span>
    <div className="ps-activity-copy">
      <span className={`ps-status ${a.status === "rejected" || a.status === "withdrawn" ? "cancelled" : a.status === "accepted" ? "registered" : "pending"}`} data-status={a.status}>{statusLabel(a.status)}</span>
      <h2><Link to={`/me/recruitment-applications/${a.application_id}`}>{a.recruitment_campaigns?.title||'Đơn ứng tuyển'}</Link></h2>
      <p>Nộp lúc {dateLabel(a.submitted_at)}</p>
    </div>
    <Link className="ps-text-link" to={`/me/recruitment-applications/${a.application_id}`}>Xem chi tiết →</Link>
   </article>)}</div> : <PersonalEmpty><p>{tab === "all" ? "Bạn chưa có đơn ứng tuyển." : `Chưa có đơn ở mục “${labels[tab]}”.`}</p></PersonalEmpty>}
  {(page > 1 || s.data.hasMore) && <Pager page={page} more={s.data.hasMore} onPage={n=>setP({status:tab,page:String(n)})} />}
 </>}</section>;
}
export function MyRecruitmentApplication({token}:{token:string}){const {applicationId=''}=useParams(),s=useRecruitment<ApplicationDetail>(`me/recruitment-applications/${applicationId}`,token);return <section className="recruit my-recruitment-result"><nav className="my-recruitments-breadcrumb" aria-label="Đường dẫn"><Link to="/me">Không gian của tôi</Link><span aria-hidden="true">/</span><Link to="/me/recruitment-applications">Đơn ứng tuyển</Link><span aria-hidden="true">/</span><span aria-current="page">Kết quả</span></nav><header className="my-result-heading"><h1>Kết quả ứng tuyển</h1></header><State {...s} />{s.data&&<>{['submitted','interviewing'].includes(s.data.item.status)&&<Interviews token={token} path={`me/recruitment-applications/${applicationId}`}/>}<ApplicationReadout token={token} data={s.data} /><div className="recruit-actions my-result-actions">{s.data.item.status==='accepted'&&s.data.item.recruitment_campaigns?.club_id&&<Link className="recruit-primary" to={`/workspace/${s.data.item.recruitment_campaigns.club_id}`}>Mở CLB <span aria-hidden="true">→</span></Link>}<Link className="recruit-button" to={`/recruitments/${s.data.item.campaign_id}`}>Thông tin đợt tuyển</Link><button type="button" onClick={s.retry}>Làm mới kết quả</button></div></>}</section>;}
