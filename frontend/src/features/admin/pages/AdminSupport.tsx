import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from '@phosphor-icons/react/dist/csr/ArrowLeft';
import { ClipboardText } from '@phosphor-icons/react/dist/csr/ClipboardText';
import { usePersonalQuery } from '../../personal/use-personal-query';
import { categories, reportCode, reportDate, type ReportPage, type SupportReport } from '../../support/support-api';
import { ReportContent } from '../../support/SupportShared';
import '../../support/support.css';

export function AdminSupport({ token }: { token: string }) {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.min(10000, Math.floor(Number(params.get('page'))) || 1));
  const category = Object.hasOwn(categories, params.get('category') || '') ? params.get('category')! : 'all';
  const q = (params.get('q') || '').slice(0, 100);
  const state = usePersonalQuery<ReportPage>(token, `admin/support-reports?${new URLSearchParams({ page: String(page), category, q, limit: '10' })}`);
  const update = (values: Record<string, string>) => setParams({ category, q, page: '1', ...values });
  return <div className="ad-support"><header className="ad-heading"><div><h1>Báo cáo sự cố</h1><p>Xem các sự cố do người dùng gửi.</p></div><button type="button" onClick={state.retry} disabled={state.loading}>Tải lại</button></header>
    <section className="ad-panel ad-data-panel"><form className="ad-filterbar sp-admin-filters" key={`${q}:${category}`} onSubmit={event => { event.preventDefault(); update({ q: String(new FormData(event.currentTarget).get('q') || '').trim() }); }}>
      <label>Tìm báo cáo<input name="q" defaultValue={q} maxLength={100} placeholder="Tìm theo tiêu đề sự cố" /></label><label>Nhóm sự cố<select value={category} onChange={event => update({ category: event.target.value })}><option value="all">Tất cả nhóm</option>{Object.entries(categories).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label><button className="ad-primary" type="submit">Tìm kiếm</button>
    </form>
    {state.error ? <div className="sp-error" role="alert"><p>{state.error}</p><button type="button" onClick={state.retry}>Thử lại</button></div> : state.loading ? <p className="sp-admin-state" role="status">Đang tải báo cáo…</p> : state.data?.items.length ? <><div className="sp-admin-summary"><span>{state.data.total} báo cáo phù hợp</span><span>Mới nhất trước</span></div><div className="ad-table-scroll"><table className="ad-table sp-admin-table"><thead><tr><th scope="col">Báo cáo</th><th scope="col">Người gửi</th><th scope="col">Ngày gửi</th><th scope="col"><span className="ad-sr-only">Thao tác</span></th></tr></thead><tbody>{state.data.items.map(item => <tr key={item.report_id}><td><span className="sp-code">{reportCode(item.report_id)}</span><strong>{item.title}</strong><small>{categories[item.category]}{item.priority === 'high' ? ' · Ảnh hưởng nhiều' : ''}</small></td><td><strong>{item.reporter?.display_name || 'Tài khoản đã xóa'}</strong><small>{item.reporter?.email}</small></td><td>{reportDate(item.created_at)}</td><td><Link className="sp-admin-detail-link" to={`/admin/support-reports/${item.report_id}`}>Xem chi tiết</Link></td></tr>)}</tbody></table></div><nav className="sp-pagination" aria-label="Phân trang báo cáo"><button type="button" disabled={page === 1} onClick={() => update({ page: String(page - 1) })}>Trang trước</button><span>Trang {page}</span><button type="button" disabled={!state.data.hasMore} onClick={() => update({ page: String(page + 1) })}>Trang sau</button></nav></> : <div className="sp-empty"><ClipboardText size={34} aria-hidden="true" /><h2>Chưa có báo cáo phù hợp</h2><p>Báo cáo mới từ người dùng sẽ xuất hiện tại đây.</p>{(category !== 'all' || q) && <button type="button" onClick={() => setParams({})}>Xóa bộ lọc</button>}</div>}
    </section></div>;
}

export function AdminSupportDetail({ token }: { token: string }) {
  const { id = '' } = useParams();
  const state = usePersonalQuery<{ item: SupportReport }>(token, `admin/support-reports/${encodeURIComponent(id)}`);
  const report = state.data?.item;

  return <div className="ad-support">
    <Link className="sp-back" to="/admin/support-reports"><ArrowLeft size={17} aria-hidden="true" /> Tất cả báo cáo</Link>
    <header className="ad-heading">
      <h1>Chi tiết báo cáo</h1>
      <button type="button" onClick={state.retry} disabled={state.loading}>Tải lại</button>
    </header>
    {state.error ? <div className="ad-panel sp-error" role="alert"><p>{state.error}</p><button type="button" onClick={state.retry}>Thử lại</button></div>
      : report ? <div className="ad-panel">
        <div className="sp-reporter">
          <span className="ad-avatar">{report.reporter?.display_name.slice(0, 1) || '?'}</span>
          <div><strong>{report.reporter?.display_name || 'Tài khoản đã xóa'}</strong><span>{report.reporter?.email}</span></div>
        </div>
        <ReportContent report={report} />
      </div> : <p role="status">Đang tải chi tiết báo cáo…</p>}
  </div>;
}
