import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { useEffect, useState } from "react";

export function DirectorySearch({ value, label, onSearch }: {
  value: string;
  label: string;
  onSearch: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <form className="dc-search" role="search" onSubmit={event => {
      event.preventDefault();
      onSearch(draft.trim());
    }}>
      <MagnifyingGlass aria-hidden size={22} />
      <label htmlFor="list-search" className="dc-sr-only">{label}</label>
      <input id="list-search" name="q" type="search" value={draft} maxLength={100}
        onChange={event => setDraft(event.target.value)} placeholder={`${label}…`} />
      <button type="submit">Tìm kiếm</button>
    </form>
  );
}

export function PeriodToolbar({ title, label, query, periods, period, onChange }: {
  title: string;
  label: string;
  query: string;
  periods: Record<string, string>;
  period: string;
  onChange: (key: "period" | "q", value: string) => void;
}) {
  return (
    <div className="dc-list-toolbar period-toolbar">
      <h1 className="dc-sr-only">{title}</h1>
      <div className="club-topics recruit-filter-bar" role="group" aria-label={`Lọc theo thời gian: ${title}`}>
        {Object.entries(periods).map(([key, text]) =>
          <button key={key} type="button" aria-pressed={period === key}
            onClick={() => onChange("period", key)}>{text}</button>)}
      </div>
      <DirectorySearch value={query} label={label} onSearch={value => onChange("q", value)} />
    </div>
  );
}
