import { ListBullets } from "@phosphor-icons/react/dist/csr/ListBullets";
import { CalendarBlank } from "@phosphor-icons/react/dist/csr/CalendarBlank";
export function PersonalListControls<T extends string>({subject, view, setView, tabs, tab, setTab}: {
  subject: string;
  view: "list" | "calendar";
  setView: (view: "list" | "calendar") => void;
  tabs: [T, string, number | string][];
  tab: T;
  setTab: (tab: T) => void;
}) {
  return <>
      <div className="ps-activities-heading">
        <div className="ps-activity-view-toggle" role="group" aria-label={`Kiểu hiển thị ${subject}`}>
          <button className={view === "list" ? "active" : ""} aria-pressed={view === "list"} aria-label="Xem dạng danh sách" title="Xem dạng danh sách" onClick={() => setView("list")}><ListBullets size={19} /></button>
          <button className={view === "calendar" ? "active" : ""} aria-pressed={view === "calendar"} aria-label="Xem dạng lịch" title="Xem dạng lịch" onClick={() => setView("calendar")}><CalendarBlank size={19} /></button>
        </div>
      </div>
      <div className="ps-activity-tabs" role="tablist" aria-label={`Lọc ${subject}`}>
        {tabs.map(([id, label, count]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{label} <span className="ps-tab-count">({count})</span></button>)}
      </div>
  </>;
}
