import {
  clubDisplayName,
  matchingAliases,
  nameMatch,
} from "../../../shared/lib/club-display";
import { activityTitle } from "../../../shared/lib/content-format";
import { publicGet } from "../../../shared/api/public-http";
import type { PublicItem, Collection } from "../types";
export type { PublicItem, Collection };
export interface PublicPage {
  items: PublicItem[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}
export interface ClubCategory {
  category_id: string;
  name: string;
}
export async function getClubCategories(signal: AbortSignal) {
  const data = await publicGet<{ items: ClubCategory[] }>(
    "club-categories",
    signal,
  );
  if (
    !Array.isArray(data.items) ||
    data.items.some(
      (item) =>
        !item ||
        typeof item.category_id !== "string" ||
        typeof item.name !== "string",
    )
  )
    throw new Error("Danh mục loại CLB chưa hợp lệ.");
  return data.items;
}
export const itemId = (kind: Collection, item: PublicItem) =>
  kind === "clubs"
    ? item.club_id
    : kind === "activities"
      ? item.activity_id
      : item.post_id;
export const itemPath = (kind: Collection, item: PublicItem) =>
  kind === "activities" && item.entry_type === "recruitment"
    ? `/recruitments/${item.campaign_id || item.activity_id}`
    : `/${kind}/${itemId(kind, item)}`;

function displayItem(kind: Collection, item: PublicItem): PublicItem {
  if (kind === "clubs")
    return { ...item, name: clubDisplayName(item.club_id, item.name) };
  const club_name = clubDisplayName(item.club_id, item.club_name);
  if (club_name === item.club_name || !item.club_name) return item;
  return {
    ...item,
    club_name,
    title:
      kind === "activities"
        ? activityTitle(item.title, item.club_name)
        : item.title,
  };
}

export async function getCollection(
  kind: Collection,
  params: string,
  signal: AbortSignal,
) {
  const query = new URLSearchParams(params);
  const term = query.get("q")?.trim();
  const matches = kind === "clubs" ? matchingAliases(term || "") : [];
  const names = publicGet<PublicPage>(kind + "?" + params, signal);
  const data = await names;
  if (
    !Array.isArray(data.items) ||
    typeof data.hasMore !== "boolean" ||
    data.items.some((item) => !item || typeof itemId(kind, item) !== "string")
  ) {
    throw new Error("Dữ liệu chưa hợp lệ. Vui lòng thử tải lại.");
  }

  if (kind === "clubs" && term && term.length <= 3 && data.page === 1 && !data.hasMore) {
    data.items = data.items.filter(item => nameMatch(item.name ?? "", term));
    data.total = data.items.length;
  }
  if (matches.length) {
    // Append matching aliases after ordinary results, retaining category filters.
    const extra = await Promise.all(
      matches.map(async ([id, original]) => {
        const lookup = new URLSearchParams(query);
        lookup.set("page", "1");
        lookup.set("q", original);
        const result = await publicGet<PublicPage>(`clubs?${lookup}`, signal);
        return result.items.find(
          (row) => row.club_id === id && row.name === original,
        );
      }),
    );
    const start = (data.page - 1) * data.limit;
    const offset = Math.max(0, start - data.total);
    const found = extra.filter((row): row is PublicItem => !!row);
    data.items = data.items.concat(found.slice(offset)).slice(0, data.limit);
    data.total += found.length;
    data.hasMore = start + data.limit < data.total;
  }
  return { ...data, items: data.items.map((item) => displayItem(kind, item)) };
}
export async function getDetail(
  kind: Collection,
  id: string,
  signal: AbortSignal,
) {
  const data = await publicGet<{ item: PublicItem }>(
    `${kind}/${encodeURIComponent(id)}`,
    signal,
  );
  if (!data.item || itemId(kind, data.item) !== id)
    throw new Error("Nội dung trả về chưa hợp lệ.");
  const item = displayItem(kind, data.item);
  if (kind === "posts") return item;
  // Keep newly edited descriptions intact, including a deliberately cleared field.
  const { default: descriptions } = await import("./community-descriptions.json");
  const copy = Object.prototype.hasOwnProperty.call(descriptions, id)
    ? descriptions[id as keyof typeof descriptions]
    : undefined;
  return copy && copy.original === item.description
    ? { ...item, description: copy.text }
    : item;
}
