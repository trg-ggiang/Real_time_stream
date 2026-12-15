import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, MagnifyingGlass, X } from "@phosphor-icons/react";
import { getCollection } from "../services/discovery-api";
import { ContentImage } from "./PublicContent";

type ClubMatch = { clubId: string; name: string; imageUrl?: string; evidence: string; source: "activity" | "profile" };
type Result = { items: ClubMatch[] };

type Props = { value?: string; category?: string; onSearch?: (value: string) => void };

export function ClubSearch({ value = "", category = "", onSearch }: Props) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string>();
  const [composing, setComposing] = useState(false);
  const [submit, setSubmit] = useState(0);
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const term = query.trim();
  const visible = open && term.length >= 2 && !composing;
  const items = result?.items ?? [];
  const active = items.findIndex(item => item.clubId === activeId);

  function close() {
    setOpen(false);
    setActiveId(undefined);
  }

  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: term, page: "1", limit: "12" });
        if (category) params.set("category", category);
        const page = await getCollection("clubs", params.toString(), controller.signal);
        if (!controller.signal.aborted) setResult({
          items: page.items.map(item => ({
            clubId: item.club_id, name: item.name || "", imageUrl: item.logo_url || item.cover_url,
            evidence: item.summary || item.description || "", source: "profile",
          })),
        });
      } catch {
        if (!controller.signal.aborted) setError("Chưa lấy được gợi ý. Nhấn Enter để thử lại.");
      }
    }, submit ? 0 : 380);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term, visible, submit, category]);

  function change(value: string) {
    setQuery(value);
    setResult(undefined);
    setError("");
    setSubmit(0);
    setActiveId(undefined);
    setOpen(true);
  }

  function select(item: ClubMatch) {
    close();
    navigate("/clubs/" + encodeURIComponent(item.clubId));
  }

  return <section className="club-ai-search" aria-label="Tìm câu lạc bộ"
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}
    onKeyDown={event => { if (event.key === "Escape") close(); }}>
    <form onSubmit={event => {
      event.preventDefault();
      if (composing) return;
      if (visible && items[active]) return select(items[active]);
      if (onSearch && term !== value) { close(); onSearch(term); return; }
      input.current?.focus();
      setOpen(true);
      setError("");
      setSubmit(n => n + 1);
    }}>
      <div className="club-ai-input">
        <MagnifyingGlass size={22} aria-hidden />
        <input ref={input} aria-label="Tìm theo tên CLB" role="combobox" autoComplete="off"
          aria-controls="club-options" aria-expanded={visible} aria-autocomplete="list"
          aria-activedescendant={visible && items[active] ? "club-option-" + active : undefined}
          value={query} onChange={event => change(event.target.value)}
          onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || !items.length || !["ArrowDown","ArrowUp"].includes(event.key)) return;
            event.preventDefault();
            setOpen(true);
            const index = event.key === "ArrowDown" ? (active + 1) % items.length : active <= 0 ? items.length - 1 : active - 1;
            setActiveId(items[index].clubId);
            document.getElementById("club-option-" + index)?.scrollIntoView?.({ block: "nearest" });
          }}
          placeholder="Tìm theo tên CLB…" maxLength={100} />
        {query && <button type="button" aria-label="Xóa tìm kiếm" className="club-ai-clear"
          onClick={() => { change(""); if (value) onSearch?.(""); input.current?.focus(); }}><X size={18} /></button>}
        <button type="submit" className="dc-button" disabled={!term && !value}>Tìm CLB</button>
        {visible && <div className="club-ai-popup" onMouseDown={event => event.preventDefault()}>
          <div role="status">{error || (!result ? "Đang tìm CLB…" : !items.length ? "Chưa thấy tên phù hợp. Thử hỏi uniCircle AI theo sở thích." : "Kết quả theo tên")}</div>
          <div id="club-options" role="listbox" aria-label="Câu lạc bộ gợi ý">
            {items.map((item, index) => {
              const name = item.name;
              return <div role="option" id={"club-option-" + index} key={item.clubId}
                aria-selected={index === active} onClick={() => select(item)}>
                <ContentImage src={item.imageUrl} fallbackText={name.slice(0, 2)} className="club-ai-avatar" />
                <div><strong>{name}</strong>
                  <span>{item.source === "activity" ? "Hoạt động · " : ""}{item.evidence || "Xem hồ sơ CLB"}</span>
                </div>
                <ArrowUpRight size={19} aria-hidden />
              </div>;
            })}
          </div>
        </div>}
      </div>
    </form>
  </section>;
}
