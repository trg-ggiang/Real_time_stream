import { activityTitle } from "../../../shared/lib/content-format";
import { Link, useLocation, useParams } from "react-router-dom";
import { authFormHref } from "../../auth/redirect";
import { AccountAction } from "../../personal/components/AccountAction";
import "../../personal/personal.css";
import { ArrowUpRight } from "@phosphor-icons/react/dist/csr/ArrowUpRight";
import { usePublicDetail } from "../hooks/use-public-query";
import {
  ContentImage,
  LinkedText,
  QueryState,
} from "../components/PublicContent";
import { publicDate } from "../../../shared/lib/content-format";
import type { Collection } from "../services/discovery-api";
import { ClubProfile } from "./ClubProfile";
import { RecruitmentPublicDetail } from "../../recruitment/PublicRecruitment";

export function PublicDetailPage({
  kind,
  signedIn,
  accessToken,
}: {
  kind: Collection;
  signedIn: boolean;
  accessToken?: string;
}) {
  const { id = "" } = useParams();
  const location = useLocation();
  const result = usePublicDetail(kind, id);
  const item = result.data;
  const login = authFormHref(
    "login",
    `${location.pathname}${location.search}${location.hash}`,
  );
  if (!item)
    return (
      <div className="dc-container dc-detail-state">
        <QueryState {...result} />
      </div>
    );
  if (kind === "clubs") return <ClubProfile item={item} />;
  if (kind === "activities" && item.entry_type === "recruitment")
    return (
      <RecruitmentPublicDetail
        id={item.campaign_id || id}
        token={accessToken}
      />
    );
  const ended = Boolean(item.ends_at && Date.parse(item.ends_at) <= Date.now());
  const cancelled = item.lifecycle_status === "cancelled";
  return (
    <article className="dc-container dc-detail-page">
      <Link className="dc-back" to={`/${kind}`}>
        ← {kind === "activities" ? "Hoạt động" : "Bài viết"}
      </Link>
      <div className="dc-detail-heading">
        <h1>
          {kind === "activities"
            ? activityTitle(item.title, item.club_name)
            : item.name || item.title}
        </h1>
        <p>{item.summary}</p>
        {kind === "posts" && (
          <p className="dc-meta">Đăng ngày {publicDate(item.published_at)}</p>
        )}
      </div>
      <ContentImage
        src={item.cover_url || item.logo_url}
        alt={`Ảnh ${item.name || item.title}`}
        className={`dc-detail-cover ${!item.cover_url && item.logo_url ? "dc-contain" : ""}`}
        eager
      />
      <div
        className={
          kind === "activities"
            ? "dc-detail-columns dc-activity-layout"
            : "dc-article-layout"
        }
      >
        <div className="dc-detail-copy">
          {kind === "activities" && <h2>Về hoạt động</h2>}
          <div className="dc-rich-text">
            <LinkedText
              text={
                item.content ||
                item.description ||
                "Nội dung đang được cập nhật."
              }
            />
          </div>
          {item.mission && (
            <>
              <h2>Điều chúng mình hướng đến</h2>
              <div className="dc-rich-text">
                <LinkedText text={item.mission} />
              </div>
            </>
          )}
        </div>
        {kind === "posts" ? (
          <footer className="dc-post-credit">
            Được chia sẻ bởi{" "}
            <Link to={`/clubs/${item.club_id}`}>
              {item.club_name && !/^(CLB|Câu lạc bộ)(?:\s|$)/iu.test(item.club_name) ? "CLB " : ""}
              {item.club_name || "CLB"}
            </Link>
          </footer>
        ) : (
          <aside className="dc-detail-aside">
            <div className="dc-information">
              <h2>Thông tin tham gia</h2>
              <dl className="dc-participation">
                {item.club_name && (
                  <div>
                    <dt>CLB tổ chức</dt>
                    <dd>
                      <Link to={`/clubs/${item.club_id}`}>
                        {item.club_name}
                      </Link>
                    </dd>
                  </div>
                )}
                <div>
                  <dt>Bắt đầu</dt>
                  <dd>{publicDate(item.starts_at)}</dd>
                </div>
                <div>
                  <dt>Kết thúc</dt>
                  <dd>{publicDate(item.ends_at)}</dd>
                </div>
                <div>
                  <dt>Hình thức</dt>
                  <dd>
                    {{
                      onsite: "Trực tiếp",
                      offline: "Trực tiếp",
                      online: "Trực tuyến",
                      hybrid: "Kết hợp",
                    }[item.format || ""] || "Đang cập nhật"}
                  </dd>
                </div>
                <div>
                  <dt>Địa điểm</dt>
                  <dd>
                    {[item.location_name, item.location_address]
                      .filter(Boolean)
                      .join(", ") || "Xem hướng dẫn từ CLB"}
                  </dd>
                </div>
                <div>
                  <dt>Hạn đăng ký</dt>
                  <dd>
                    {publicDate(item.registration_closes_at || item.starts_at)}
                  </dd>
                </div>
                <div>
                  <dt>Sức chứa</dt>
                  <dd>
                    {item.capacity == null
                      ? "Không giới hạn theo cấu hình"
                      : `${item.capacity} người`}
                  </dd>
                </div>
              </dl>
              {item.contact_email && (
                <p>
                  <span>
                    <span className="dc-meta">Email liên hệ</span>
                    <br />
                    {item.contact_email}
                  </span>
                </p>
              )}
              {item.contact_phone && (
                <p>
                  <span>
                    <span className="dc-meta">Điện thoại</span>
                    <br />
                    {item.contact_phone}
                  </span>
                </p>
              )}
              {signedIn && accessToken ? (
                <AccountAction
                  key={`${kind}:${id}`}
                  token={accessToken}
                  id={id}
                  kind="registration"
                  unavailable={
                    ended ||
                    cancelled ||
                    (!!item.registration_closes_at &&
                      Date.parse(item.registration_closes_at) <= Date.now())
                  }
                />
              ) : cancelled || ended ? (
                <p className="dc-event-status">
                  {cancelled ? "Hoạt động đã hủy" : "Hoạt động đã kết thúc"}
                </p>
              ) : (
                <a className="dc-button" href={login}>
                  Đăng nhập để đăng ký <ArrowUpRight aria-hidden="true" />
                </a>
              )}

            </div>
          </aside>
        )}
      </div>
    </article>
  );
}
