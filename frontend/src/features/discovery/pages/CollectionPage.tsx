import "./club-directory.css";
import { ClubSearch } from "../components/ClubSearch";
import { PaginationButton } from "../../../shared/components/PaginationButton";
import { Link, useSearchParams } from "react-router-dom";
import { DirectorySearch, PeriodToolbar } from "../components/PeriodToolbar";

import { useCollection } from "../hooks/use-public-query";
import { ContentCards, QueryState } from "../components/PublicContent";
import { ClubCategoryFilter } from "../components/ClubCategoryFilter";
import type { Collection } from "../services/discovery-api";
export function CollectionPage({ kind }: { kind: Collection }) {
  const [params, setParams] = useSearchParams();
  const q = params.get("q")?.slice(0, 100) || "";
  const rawPage = Number(params.get("page") || 1);
  const page = Number.isInteger(rawPage)
    ? Math.max(1, Math.min(10000, rawPage))
    : 1;
  const period = ["upcoming", "past"].includes(params.get("period") || "")
    ? params.get("period")!
    : "all";
  const category = kind === "clubs" ? params.get("category") || "" : "";

  const query = new URLSearchParams({
    page: String(page),
    limit: "12",
    ...(q && { q }),
    ...(category && { category }),
    ...(kind === "activities" && { period }),
  });
  const result = useCollection(kind, query.toString());
  function update(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values))
      value ? next.set(key, value) : next.delete(key);
    setParams(next);
  }
  return (
    <div className="dc-container dc-list-page club-directory">
      <Link className="dc-back" to="/">
        ← Khám phá
      </Link>
      {kind === "activities" ? <PeriodToolbar
        title="Hoạt động" label="Tìm theo tiêu đề" query={q} period={period}
        periods={{all:"Tất cả",upcoming:"Sắp diễn ra",past:"Đã kết thúc"}}
        onChange={(key,value) => update({ [key]: key==="period" && value==="all" ? "" : value, page:"" })}
      /> : (
      <div className="dc-list-toolbar">
        <h1>{kind === "clubs" ? "Câu lạc bộ" : "Bài viết"}</h1>
        {kind === "clubs"
          ? <ClubSearch key={JSON.stringify([q, category])} value={q} category={category}
              onSearch={value => update({ q: value, page: "" })} />
          : <DirectorySearch value={q} label="Tìm theo tiêu đề"
              onSearch={value => update({ q: value, page: "" })} />}
        {kind === "clubs" && (
          <ClubCategoryFilter
            value={category}
            onChange={(value) => update({ category: value, page: "" })}
          />
        )}
      </div>
      )}
      {kind === "clubs" && (q || category) && <button className="club-reset" type="button" onClick={()=>{update({category:"",q:"",page:""});}}>Xóa bộ lọc</button>}
      {kind === "clubs" && <p className="dc-result-count" role="status">
        {result.loading
          ? "Đang tìm nội dung…"
          : result.error
            ? "Chưa tải được kết quả"
            : `${result.data?.total ?? 0} kết quả${q ? ` cho “${q}”` : ""}`}
      </p>}
      {result.data?.items.length ? (
        <ContentCards kind={kind} items={result.data.items} directory />
      ) : (
        <QueryState
          {...result}
          empty={kind === "clubs"
            ? "Chưa có câu lạc bộ phù hợp."
            : "Chưa có nội dung phù hợp."}
        />
      )}

      <nav className="dc-pagination" aria-label="Phân trang">
        <PaginationButton direction="previous" disabled={page <= 1 || result.loading}
          onClick={() => update({ page: String(page - 1) })} />
        <span>Trang {page}</span>
        <PaginationButton direction="next" disabled={!result.data?.hasMore || result.loading}
          onClick={() => update({ page: String(page + 1) })} />
      </nav>
    </div>
  );
}
