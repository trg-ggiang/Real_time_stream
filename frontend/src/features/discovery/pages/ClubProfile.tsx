import { activityTitle } from "../../../shared/lib/content-format";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight } from "@phosphor-icons/react/dist/csr/ArrowRight";
import {
  ContentImage,
  LinkedText,
  QueryState,
} from "../components/PublicContent";
import { useCollection } from "../hooks/use-public-query";
import type { PublicItem } from "../types";
import { publicDate, publicDateOnly } from "../../../shared/lib/content-format";
import "./club-profile.css";

export function ClubProfile({ item }: { item: PublicItem }) {
  const { search } = useLocation();
  const id = item.club_id;
  const posts = useCollection(
    "posts",
    "page=1&limit=3&club_id=" + encodeURIComponent(id),
  );
  const events = useCollection(
    "activities",
    "page=1&limit=3&club_id=" + encodeURIComponent(id),
  );
  const activities = events.data?.items.filter(
    (event) => event.club_id === id && event.entry_type === "activity",
  );
  const chair = item.chairperson;
  const description = item.description?.includes("Biên soạn từ nguồn công khai")
    ? item.description.split(/\n(?:Nguồn:|Ảnh đại diện|Fanpage:)/)[0].trim()
    : item.description;
  const stories = posts.data?.items
    .filter((post) => post.club_id === id)
    .slice(0, 3);
  return (
    <article className="dc-container club-profile">
      <Link className="dc-back" to={"/clubs" + search}>
        ← Câu lạc bộ
      </Link>
      <header className="club-intro">
        <div className="club-heading">
          {item.logo_url &&
            item.cover_url &&
            item.logo_url !== item.cover_url && (
              <ContentImage
                src={item.logo_url}
                className="club-emblem"
                showFallbackText={false}
              />
            )}
          <h1>{item.name}</h1>
        </div>
        <ContentImage
          className={
            item.cover_url
              ? "dc-detail-cover club-banner"
              : "dc-detail-cover dc-contain"
          }
          src={
            item.cover_url ||
            item.logo_url ||
            "/images/guest/campus-bright-1000.jpg"
          }
          alt={item.name}
          eager
        />
      </header>
      <nav className="club-jumps" aria-label="Nội dung CLB">
        <a href="#about">Giới thiệu</a>
        <a href="#events">Sự kiện</a>
        {!!stories?.length && <a href="#stories">Bài viết</a>}
        <a href="#organizer">Chủ nhiệm</a>
      </nav>
      <div className="club-layout">
        <div className="club-main">
          <section id="about" className="club-about">
            <h2>Về chúng mình</h2>
            <p>
              <LinkedText
                text={description || item.summary || item.mission}
                compactLinks
              />
            </p>
          </section>
          <section id="events" className="club-events">
            <h2>Cậu sẽ được tham gia</h2>
            {!events.data && <QueryState {...events} />}
            {activities?.map((event) => (
              <Link
                className="club-event"
                key={event.activity_id}
                to={"/activities/" + event.activity_id}
              >
                {event.cover_url && event.cover_url !== item.logo_url ? (
                  <ContentImage className="event-photo" src={event.cover_url} />
                ) : event.starts_at && (
                  <div className="club-date" aria-hidden="true">
                    <b>{new Date(event.starts_at).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",day:"2-digit"})}</b>
                    {new Date(event.starts_at).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",month:"long"})}
                  </div>
                )}
                <div>
                  <time dateTime={event.starts_at}>
                    {publicDate(event.starts_at)}
                  </time>
                  <h3>{activityTitle(event.title, event.club_name)}</h3>
                  <span>
                    {event.location_name ||
                      (event.format === "online" ? "Trực tuyến" : "")}
                  </span>
                </div>
              </Link>
            ))}
            {activities?.length === 0 && (
              <p>{item.mission || "Chưa có sự kiện công khai."}</p>
            )}
          </section>
        </div>
        <aside id="organizer" className="club-organizer">
          <h2>Chủ nhiệm CLB</h2>
          {chair ? (
            <div className="chair-identity">
              <ContentImage
                src={chair.avatar_url}
                className="chair-avatar"
                fallbackText={chair.name
                  .split(/\s+/)
                  .slice(-2)
                  .map((word) => word[0])
                  .join("")
                  .toUpperCase()}
              />
              <strong>{chair.name}</strong>
            </div>
          ) : (
            <p>Chưa cập nhật</p>
          )}
          {item.contact_email && (
            <a href={"mailto:" + item.contact_email}>Liên hệ CLB</a>
          )}
        </aside>
      </div>
      {!posts.data && <QueryState {...posts} />}
      {stories && stories.length > 0 && (
        <section id="stories" className="club-news">
          <h2>Bài viết nổi bật</h2>
          <div className="club-stories">
            {stories.map((post) => (
              <Link
                className="club-story"
                key={post.post_id}
                to={"/posts/" + post.post_id}
              >
                {post.cover_url && (
                  <ContentImage className="club-thumb" src={post.cover_url} />
                )}
                <div>
                  {post.published_at && (
                    <time dateTime={post.published_at}>
                      {publicDateOnly(post.published_at)}
                    </time>
                  )}
                  <h3>{post.title}</h3>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
      <div className="club-join">
        <Link className="dc-button" to={`/recruitments?club_id=${encodeURIComponent(id)}`}>
          Tham gia cùng chúng tớ
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
