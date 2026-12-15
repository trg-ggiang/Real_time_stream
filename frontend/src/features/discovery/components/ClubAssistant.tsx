import { useAssistantSize } from "./useAssistantSize";
import { useEffect, useRef, useState } from "react";
import {
  ArrowsInSimple,
  ArrowsOutSimple,
  ArrowUp,
  ArrowUpRight,
  CalendarBlank,
  Compass,
  GitDiff,
  UsersThree,
  X,
  ArrowCounterClockwise,
} from "@phosphor-icons/react";
import { Link, useLocation } from "react-router-dom";
import { ContentImage } from "./PublicContent";
import "./club-assistant.css";

type Reply = {
  answer: string;
  choices?: string[];
  followUp?: string;
  goal?: string;
  clubIds: string[];
  cards: { name: string; detail: string; image: string; path: string }[];
};
type Turn = { question: string; reply?: Reply; error?: string };
const examples = [
  ["Mình chưa biết nên chọn CLB nào", Compass],
  ["Có hoạt động gì sắp tới?", CalendarBlank],
  ["CLB nào đang tuyển thành viên?", UsersThree],
  ["So sánh HUROS và GVC", GitDiff],
] as const;

function Mark() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
      <path
        fill="currentColor"
        d="M14 2C15.7 12 18 14.3 28 16C18 17.7 15.7 20 14 30C12.3 20 10 17.7 0 16C10 14.3 12.3 12 14 2Z"
      />
      <path fill="#72d8ef" d="M26 0Q26 6 32 6Q26 6 26 12Q26 6 20 6Q26 6 26 0" />
    </svg>
  );
}

export function ClubAssistant() {
  const { size, compact, setCompact, grip } = useAssistantSize();
  const toggleLabel = compact ? "Khôi phục kích thước" : "Thu nhỏ khung chat";
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const input = useRef<HTMLTextAreaElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const { pathname } = useLocation();
  const last = turns.at(-1);
  const busy = !!last && !last.reply && !last.error;
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    const area = log.current;
    if (!open || !area) return;
    const turn = area.querySelector<HTMLElement>(".uca-turn:last-child");
    area.scrollTop = turn
      ? Math.min(area.scrollHeight - area.clientHeight, turn.offsetTop - 16)
      : 0;
  }, [turns, open]);

  function close() {
    setOpen(false);
    requestAnimationFrame(() =>
      launcher.current?.focus({ preventScroll: true }),
    );
  }
  function reset() {
    request.current?.abort();
    request.current = null;
    setDraft("");
    setTurns([]);
    input.current?.focus();
  }
  async function send(value: string) {
    const question = value.trim();
    if (request.current || question.length < 2) return;
    const controller = new AbortController();
    request.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 23000);
    const update = (data: Partial<Turn>) => {
      if (request.current === controller)
        setTurns((prev) => [...prev.slice(0, -1), { question, ...data }]);
    };
    const pageClub = pathname.match(
      /^\/clubs\/([a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})$/i,
    )?.[1];
    const context = [
      ...new Set(
        turns
          .slice(-5)
          .reverse()
          .flatMap((t) => t.reply?.clubIds ?? []),
      ),
    ].slice(0, 15);
    if (pageClub && /(?:clb|câu lạc bộ) (?:này|đó)/i.test(question))
      context.unshift(pageClub);
    else if (pageClub && !context.length) context.push(pageClub);
    setTurns((prev) => [...prev.slice(-29), { question }]);
    setDraft("");
    input.current?.focus();
    try {
      const base = (import.meta.env.VITE_API_URL?.trim() || "").replace(
        /\/$/,
        "",
      );
      const r = await fetch(base + "/api/public/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          context: context.slice(0, 15),
          previousGoal: last?.reply?.goal,
        }),
        signal: controller.signal,
      });
      if (r.status === 429)
        return update({
          error: "Bạn đã gửi nhiều câu liên tiếp. Thử lại sau một phút nhé.",
        });
      if (!r.ok) throw new Error();
      update({ reply: await r.json() });
    } catch {
      update({
        error:
          "Chưa lấy được thông tin. Bạn có thể thử lại hoặc mở danh mục CLB.",
      });
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) request.current = null;
    }
  }
  if (!open)
    return (
      <button
        className="uca-launch"
        ref={launcher}
        onClick={() => setOpen(true)}
        aria-label="Hỏi uniCircle AI"
      >
        <Mark /> <span>Hỏi uniCircle AI</span>
      </button>
    );
  return (
    <aside
      className={last?.reply?.followUp ? "uca uca-guided" : "uca"}
      data-compact={compact}
      style={compact ? undefined : size}
      role="dialog"
      aria-label="Trợ lý uniCircle AI"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div
        {...grip}
        className="uca-grip"
        role="group"
        tabIndex={0}
        aria-label="Đổi kích thước bằng phím mũi tên. Nhấn Home để đặt lại."
        title="Kéo để đổi kích thước · Home để đặt lại"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path
            d="M3 9L9 3M3 15L15 3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="uca-head">
        <Mark />
        <div>
          <strong>uniCircle AI</strong>
          <small>Trợ lý khám phá CLB</small>
        </div>
        {!!turns.length && (
          <button
            onClick={reset}
            title="Cuộc trò chuyện mới"
            aria-label="Cuộc trò chuyện mới"
          >
            <ArrowCounterClockwise size={20} />
          </button>
        )}
        <button
          onClick={() => setCompact(!compact)}
          title={toggleLabel}
          aria-label={toggleLabel}
        >
          {compact ? (
            <ArrowsOutSimple size={20} />
          ) : (
            <ArrowsInSimple size={20} />
          )}
        </button>
        <button onClick={close} aria-label="Thu gọn trợ lý">
          <X size={21} />
        </button>
      </div>
      <div ref={log} className="uca-log" role="log" aria-live="polite">
        {!turns.length ? (
          <div className="uca-start">
            <h2>Bạn muốn khám phá gì?</h2>
            <p>
              Kể mình nghe sở thích của bạn hoặc hỏi về một CLB bạn đang để ý.
            </p>
            {examples.map(([question, Icon]) => (
              <button key={question} onClick={() => send(question)}>
                <Icon size={21} />
                <span>{question}</span>
                <ArrowUpRight size={17} />
              </button>
            ))}
          </div>
        ) : (
          turns.map((t, i) => (
            <div className="uca-turn" key={i}>
              <div className="uca-question">{t.question}</div>
              <div className="uca-answer">
                <Mark />
                <div>
                  <p>
                    {t.error || t.reply?.answer || "Đang xem thông tin CLB…"}
                  </p>
                  {t.error && (
                    <>
                      <button onClick={() => send(t.question)} disabled={busy}>
                        Thử lại
                      </button>{" "}
                      <Link to="/clubs" onClick={close}>
                        Xem CLB
                      </Link>
                    </>
                  )}
                  {t.reply?.cards.map((card) => (
                    <Link
                      className="uca-card"
                      key={card.path}
                      to={card.path}
                      onClick={() => {
                        if (!size) setCompact(true);
                      }}
                    >
                      <ContentImage
                        src={card.image}
                        fallbackText={card.name.slice(0, 2)}
                      />
                      <div>
                        <strong>{card.name}</strong>
                        <small>{card.detail}</small>
                      </div>
                      <ArrowUpRight size={17} />
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
      {last?.reply?.followUp && (
        <div className="uca-advice">
          <p>{last.reply.followUp}</p>
          <div className="uca-follow">
            {last.reply.choices?.map((label) => (
              <button key={label} onClick={() => send(label)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {last?.reply?.clubIds.length === 1 &&
        !last.reply.choices?.length &&
        !last.reply.cards.some((c) => !c.path.startsWith("/clubs/")) && (
          <div className="uca-follow">
            {["Hoạt động", "Liên hệ", "Tuyển thành viên"].map((label) => (
              <button key={label} onClick={() => send(label + " của CLB này?")}>
                {label}
              </button>
            ))}
          </div>
        )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <div>
          <textarea
            rows={2}
            maxLength={300}
            ref={input}
            placeholder="Hỏi về câu lạc bộ…"
            aria-label="Câu hỏi của bạn"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void send(draft);
              }
            }}
          />
          <button
            disabled={busy || draft.trim().length < 2}
            aria-label="Gửi câu hỏi"
          >
            <ArrowUp size={21} weight="bold" />
          </button>
        </div>
        <small>Chỉ dùng thông tin công khai. Tránh gửi dữ liệu cá nhân.</small>
      </form>
    </aside>
  );
}
