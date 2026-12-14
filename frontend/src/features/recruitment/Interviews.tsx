import { useState } from 'react';
import { confirmAction } from '../../shared/lib/confirm-action';
import { meetingInviteUrl } from '../meeting/services/meetings-api';
import { useRecruitment, useWrite, write } from './recruitment-api';
import { State } from './WorkspaceRecruitment';

interface Slot {
  id: string;
  department: string;
  starts: string;
  ends: string;
  mine: boolean;
  host: string;
  booked: boolean;
  name?: string;
  request?: string;
  editable?: boolean;
  requestable?: boolean;
  code?: string;
  session?: string;
}
interface Schedule {
  departments: { id: string; name: string }[];
  slots: Slot[];
  pending?: {
    applicant: string;
    name: string;
    department: string;
    options: string[];
  }[];
}
type Props = { token: string; path: string; manager?: boolean };
const zone = 'Asia/Ho_Chi_Minh';
const clock = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: zone,
});
const dateLabel = new Intl.DateTimeFormat('vi-VN', {
  timeZone: zone,
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
function hours(slot: Slot) {
  return (
    clock.format(new Date(slot.starts)) +
    ' - ' +
    clock.format(new Date(slot.ends))
  );
}
function range(slot: Slot) {
  const start = new Date(slot.starts);
  const day = start.toLocaleDateString('vi-VN', { timeZone: zone });
  return `${day} · ${hours(slot)}`;
}

function SlotForm({
  department,
  submit,
  children,
}: {
  department?: string;
  children: React.ReactNode;
  submit: (body: unknown, message: string) => Promise<void>;
}) {
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [duration, setDuration] = useState(20);
  const [error, setError] = useState('');
  const minutes = (value: string) =>
    Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const length = minutes(end) - minutes(start);
  const count = Math.floor(length / duration);
  const problem =
    !start || !end
      ? 'Nhập đủ giờ bắt đầu và kết thúc.'
      : length <= 0
        ? 'Giờ kết thúc phải sau giờ bắt đầu.'
        : count < 1
          ? 'Khoảng giờ chưa đủ cho một ca.'
          : count > 24
            ? 'Tối đa 24 ca mỗi lần. Hãy thu ngắn khoảng giờ hoặc tăng thời lượng.'
            : '';
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (problem) return;
        const day = new FormData(e.currentTarget).get('day');
        const at = (value: string) => new Date(day + 'T' + value + ':00+07:00');
        if (at(start).getTime() <= Date.now())
          return setError('Chọn giờ bắt đầu trong tương lai.');
        void submit(
          {
            action: 'add',
            department,
            start: at(start).toISOString(),
            end: at(end).toISOString(),
            duration,
          },
          'Đã mở ' + count + ' ca phỏng vấn.',
        );
      }}
      onChange={() => setError('')}
    >
      <div className="interview-add">
        <label>
          Ngày phỏng vấn
          <input name="day" type="date" required />
        </label>
        <label>
          Giờ bắt đầu
          <input
            type="time"
            value={start}
            required
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          Giờ kết thúc
          <input
            type="time"
            value={end}
            required
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <label>
          Thời lượng mỗi ca
          <select
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
          >
            {[10, 15, 20, 25, 30, 45, 60].map((n) => (
              <option key={n} value={n}>
                {n} phút
              </option>
            ))}
          </select>
        </label>
      </div>
      {(error || problem) && (
        <p role="alert" className="recruit-error">
          {error || problem}
        </p>
      )}
      <div className="interview-actions">
        <button type="submit" disabled={!department || !!problem}>
          Mở ca của tôi
        </button>
        {children}
      </div>
    </form>
  );
}

export function Interviews(props: Props) {
  const [open, setOpen] = useState(!props.manager);
  return (
    <details
      className="recruit-panel interview"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>Lịch phỏng vấn</summary>
      {open && <Planner key={props.path} {...props} />}
    </details>
  );
}

function Planner({ token, path, manager }: Props) {
  const url = path + '/interviews';
  const state = useRecruitment<Schedule>(url, token);
  const mutation = useWrite();
  const [editing, setEditing] = useState('');
  const [selected, select] = useState('');
  const [notice, setNotice] = useState('');
  const data = state.data;
  const dept =
    data?.departments.find((d) => d.id === selected) ?? data?.departments[0];
  const slots = data?.slots.filter((s) => s.department === dept?.id) ?? [];
  const [filterDay, setFilterDay] = useState('');
  const groups = new Map<string, Slot[]>();
  if (manager)
    for (const slot of slots) {
      const day = dateLabel.format(new Date(slot.starts));
      const group = groups.get(day);
      if (group) group.push(slot);
      else groups.set(day, [slot]);
    }
  const visibleDay = groups.has(filterDay) ? filterDay : '';
  const canAssign = data?.pending?.some(
    (a) => a.department === dept?.id && a.options.length > 0,
  );
  const booked = slots.find((s) => s.booked);
  async function save(body: unknown, message: string) {
    setNotice('');
    const result = await mutation.run(() =>
      write<{ assigned?: number }>(token, url, body),
    );
    if (result) {
      setEditing('');
      setNotice(
        result.assigned === undefined
          ? message
          : 'Đã xếp thêm ' + result.assigned + ' lịch phỏng vấn.',
      );
      state.retry();
    }
  }
  return (
    <>
      <State {...state} />
      {data && (
        <fieldset disabled={mutation.busy}>
          {manager && (
            <label className="interview-department">
              Ban phỏng vấn
              <select
                value={dept?.id}
                onChange={(e) => {
                  select(e.target.value);
                  setFilterDay('');
                  setNotice('');
                  mutation.setError('');
                }}
              >
                {data.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {manager ? (
            <div key={dept?.id}>
              <SlotForm department={dept?.id} submit={save}>
                <button
                  className="recruit-primary"
                  type="button"
                  disabled={!canAssign}
                  onClick={async () => {
                    if (
                      await confirmAction(
                        'Xếp lịch trên tất cả các ngày cho ' +
                          dept?.name +
                          ' và tạo phòng riêng cho từng cặp? Lịch đã chốt sẽ được giữ nguyên.',
                      )
                    )
                      await save(
                        { action: 'assign', department: dept?.id },
                        '',
                      );
                  }}
                >
                  Xếp lịch tự động
                </button>
              </SlotForm>
              {!slots.length && (
                <p>Chưa có ca.</p>
              )}
              {!!groups.size && (
                <div className="interview-list-head">
                  <h3>Ca phỏng vấn</h3>
                  <label>
                    <select
                      aria-label="Lọc theo ngày"
                      value={visibleDay}
                      onChange={(e) => setFilterDay(e.target.value)}
                    >
                      <option value="">Tất cả các ngày</option>
                      {Array.from(groups.keys(), (day) => (
                        <option key={day}>{day}</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              {Array.from(groups, ([day, entries]) =>
                visibleDay && day !== visibleDay ? null : (
                  <section className="interview-day" key={day}>
                    <h4>{day}</h4>
                    {entries.map((s) => (
                      <div className="interview-row" key={s.id}>
                        <div>
                          <strong>{hours(s)}</strong>
                          <div className="recruit-muted">{s.host}</div>
                        </div>
                        <span
                          className={s.booked ? undefined : 'interview-free'}
                        >
                          {s.booked ? s.name : 'Còn trống'}
                        </span>
                        <div className="interview-tools">
                          <Room slot={s} />
                          {s.mine && s.editable && (
                            <button
                              type="button"
                              aria-expanded={editing === s.id}
                              onClick={() =>
                                setEditing(editing === s.id ? '' : s.id)
                              }
                            >
                              Chỉnh sửa
                            </button>
                          )}
                        </div>
                        {s.request && (
                          <p className="interview-change">
                            Xin đổi lịch: {s.request}
                          </p>
                        )}
                        {editing === s.id && s.mine && s.editable && (
                          <EditInterview
                            slot={s}
                            slots={slots}
                            pending={data.pending || []}
                            save={save}
                          />
                        )}
                      </div>
                    ))}
                  </section>
                ),
              )}
            </div>
          ) : booked ? (
            <div className="interview-row">
              <div>
                <strong>{range(booked)}</strong>
                <div>Người phỏng vấn: {booked.host}</div>
              </div>
              <Room slot={booked} />
              {booked.request ? (
                <p className="interview-change">
                  Đang chờ CLB xử lý yêu cầu đổi lịch. Lịch hiện tại vẫn có hiệu
                  lực.
                </p>
              ) : (
                booked.requestable && (
                  <details className="interview-change">
                    <summary>Xin đổi lịch</summary>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void save(
                          {
                            session: booked.session,
                            reason: String(
                              new FormData(e.currentTarget).get('reason'),
                            ).trim(),
                          },
                          'Đã gửi yêu cầu đổi lịch.',
                        );
                      }}
                    >
                      <label>
                        Lý do và thời gian bạn có thể tham gia
                        <textarea name="reason" required maxLength={500} />
                      </label>
                      <button className="recruit-primary" type="submit">
                        Gửi yêu cầu
                      </button>
                    </form>
                  </details>
                )
              )}
            </div>
          ) : (
            <p>Đang chờ CLB xếp lịch phỏng vấn.</p>
          )}
        </fieldset>
      )}
      {mutation.error && (
        <p className="recruit-error" role="alert">
          {mutation.error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
    </>
  );
}

function Room({ slot }: { slot: Slot }) {
  return slot.code && slot.session ? (
    <a
      className="recruit-primary"
      href={
        meetingInviteUrl(window.location.origin, slot.code, slot.session).href
      }
    >
      Mở phòng
    </a>
  ) : null;
}

function EditInterview({
  slot,
  slots,
  pending,
  save,
}: {
  slot: Slot;
  slots: Slot[];
  pending: NonNullable<Schedule['pending']>;
  save: (body: unknown, message: string) => Promise<void>;
}) {
  const [candidate, pick] = useState('');
  const [destination, move] = useState('');
  const candidates = pending.filter(
    (a) =>
      a.department === slot.department &&
      (slot.booked || a.options.includes(slot.id)),
  );
  const openings = slots.filter(
    (s) => s.id !== slot.id && s.mine && s.editable && !s.booked,
  );
  async function apply(action: string, question: string, message: string) {
    if (await confirmAction(question, action === 'cancel'))
      await save(
        {
          action,
          slot: slot.id,
          session: slot.session,
          ...(action === 'replace' ? { applicant: candidate } : {}),
          ...(action === 'move' ? { destination } : {}),
        },
        message,
      );
  }
  return (
    <div className="interview-change">
      {candidates.length > 0 && (
        <div>
          <label>
            {slot.booked ? 'Đổi ứng viên' : 'Chọn ứng viên'}
            <select value={candidate} onChange={(e) => pick(e.target.value)}>
              <option value="">Chọn hồ sơ</option>
              {candidates.map((a) => (
                <option value={a.applicant} key={a.applicant}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!candidate}
            onClick={() =>
              apply(
                'replace',
                slot.booked
                  ? 'Đổi ứng viên và đưa hồ sơ hiện tại về danh sách chờ?'
                  : 'Xếp ứng viên vào ca này?',
                'Đã cập nhật ứng viên.',
              )
            }
          >
            Lưu ứng viên
          </button>
        </div>
      )}
      {slot.booked && openings.length > 0 && (
        <div>
          <label>
            Chuyển sang ca trống
            <select value={destination} onChange={(e) => move(e.target.value)}>
              <option value="">Chọn ca mới</option>
              {openings.map((s) => (
                <option key={s.id} value={s.id}>
                  {range(s)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!destination}
            onClick={() =>
              apply(
                'move',
                'Chuyển ứng viên sang ca đã chọn và đóng phòng cũ?',
                'Đã đổi lịch.',
              )
            }
          >
            Đổi lịch
          </button>
        </div>
      )}
      <div>
        {slot.request && (
          <button
            type="button"
            onClick={() =>
              apply(
                'decline',
                'Từ chối yêu cầu đổi lịch?',
                'Đã giữ lịch hiện tại.',
              )
            }
          >
            Giữ lịch cũ
          </button>
        )}
        <button
          type="button"
          className="recruit-danger"
          onClick={() =>
            apply(
              'cancel',
              slot.booked
                ? 'Hủy buổi phỏng vấn và đưa ứng viên về danh sách chờ?'
                : 'Hủy ca trống này?',
              'Đã hủy ca.',
            )
          }
        >
          {slot.booked ? 'Hủy phỏng vấn' : 'Hủy ca'}
        </button>
      </div>
    </div>
  );
}
