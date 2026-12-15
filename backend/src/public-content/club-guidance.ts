import { normalize } from "./club-names";

export const goals = [
  "explore",
  "friends",
  "confidence",
  "creative",
  "fitness",
  "quiet",
] as const;
export type Goal = (typeof goals)[number];
export const isGoal = (value: unknown): value is Goal =>
  goals.some((goal) => goal === value);

const directions = {
  friends: {
    label: "Kết bạn mới",
    intro:
      "Để dễ bắt chuyện, bạn có thể bắt đầu bằng một việc cả nhóm cùng làm.",
    categories: ["tinh nguyen"],
    evidence: [
      "tinh nguyen",
      "to chuc su kien",
      "tro chuyen",
      "du an cong dong",
      "giao luu",
    ],
  },
  confidence: {
    label: "Tự tin hơn",
    intro:
      "Để tập nói trước người khác, bạn có thể thử trình bày một ý kiến ngắn hoặc luyện hội thoại.",
    categories: ["ky nang"],
    evidence: [
      "tranh bien",
      "thuyet trinh",
      "giao tiep",
      "tro chuyen",
      "hung bien",
    ],
  },
  creative: {
    label: "Thử sức sáng tạo",
    intro:
      "Bạn có thể bắt đầu với một sản phẩm nhỏ, chẳng hạn một bức ảnh, một bản vẽ hay một đoạn phim.",
    categories: [],
    evidence: [
      "nhiep anh",
      "my thuat",
      "lam phim",
      "guitar",
      "hoi hoa",
      "sang tac",
    ],
  },
  fitness: {
    label: "Rèn sức khỏe",
    intro:
      "Bạn muốn vận động theo nhịp riêng hay chơi cùng một đội? Hãy xem các lựa chọn này.",
    categories: [],
    evidence: [
      "chay bo",
      "bong da",
      "da bong",
      "cau long",
      "boi loi",
      "bong ro",
      "bong chuyen",
      "vo thuat",
    ],
  },
  quiet: {
    label: "Sinh hoạt nhẹ nhàng",
    intro:
      "Nếu bạn muốn làm quen từ từ, thử bắt đầu bằng một sở thích mà bạn có thể chia sẻ với từng người.",
    categories: [],
    evidence: ["doc sach", "co vua", "hoi hoa", "my thuat", "nhiep anh"],
  },
};
type Direction = keyof typeof directions;
const keys = Object.keys(directions) as Direction[];
export function explicitGoal(query: string) {
  return keys.find((key) => normalize(directions[key].label) === query);
}

// Use a fast path only when removing the background leaves no specific interest.
export function clearGoal(q: string): Goal | undefined {
  const quick = explicitGoal(q);
  if (quick) return quick;
  const goal = fallbackGoal(q);
  if (!goal) return;
  const rest = q
    .replace(
      /\b(sinh vien|tan sinh vien|nam nhat|nam 1|huong noi|ngai giao tiep|ket ban|tu tin hon|cau lac bo|phu hop|chua biet|bat dau tu dau|tham gia|nen chon|goi y|tim hieu|so thich|minh|toi|em|ban|moi|la|thi|co|clb|nao|gi|duoc|khong|nen|vao|chon|rat|kha|voi|mot|muon|thich|cho|nhi|a|hay|tu van|nhung|va)\b/g,
      "",
    )
    .trim();
  if (!rest) return goal;
}

// Keep guidance available when the provider is offline. Never replace a concrete interest.
export function fallbackGoal(q: string): Goal | undefined {
  if (
    /\b(khong muon|khong thich|ngoai tru|tru|yeu cau|dieu kien|duoc khong|tuyen|hoc phi)\b/.test(
      q,
    )
  )
    return;
  if (
    /\b(thich|dam me|quan tam|muon hoc)\b/.test(q) &&
    !/chua (biet|ro).*thich/.test(q)
  )
    return;
  if (/\b(huong noi|ngai giao tiep)\b/.test(q)) return "quiet";
  if (/\b(ket ban|lam quen ban|mo rong moi quan he)\b/.test(q))
    return "friends";
  if (/\b(tu tin hon|bot nhut nhat)\b/.test(q)) return "confidence";
  if (/\b(ren luyen suc khoe|ren suc khoe)\b/.test(q)) return "fitness";
  if (
    /\b(tan sinh vien|nam nhat|nam 1|chua biet|chua ro so thich|khong biet nen|chua co so thich|bat dau tu dau)\b/.test(
      q,
    )
  )
    return "explore";
}

type Profile = {
  id: string;
  original: string;
  name: string;
  about: string;
  image: string;
};
export function guidance(
  goal: Goal,
  clubs: Profile[],
  categories: Map<string, string[]>,
  previous?: Goal,
) {
  const groups = keys
    .map((key) => {
      const direction = directions[key];
      const ranked = clubs
        .map((club) => {
          const names = normalize(club.original + " " + club.name);
          const profile = normalize(club.about);
          const labels = (categories.get(club.id) ?? []).map(normalize);
          const score =
            direction.evidence.reduce(
              (sum, phrase) =>
                sum +
                ((" " + names + " ").includes(" " + phrase + " ")
                  ? 4
                  : (" " + profile + " ").includes(" " + phrase + " ")
                    ? 1
                    : 0),
              0,
            ) +
            direction.categories.filter((label) => labels.includes(label))
              .length *
              2;
          return { club, score, category: labels[0] };
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score);
      return { key, ...direction, ranked };
    })
    .filter((group) => group.ranked.length);
  const cards: { name: string; detail: string; image: string; path: string }[] =
    [];
  const clubIds: string[] = [];
  const used = new Set<string>();
  for (const group of groups) {
    if (goal !== "explore" && goal !== group.key) continue;
    for (const { club, category } of group.ranked) {
      if (
        clubIds.includes(club.id) ||
        (goal === "explore" && category && used.has(category))
      )
        continue;
      if (category) used.add(category);
      clubIds.push(club.id);
      const detail = club.about.split(/(?<=[.!?])\s/)[0];
      cards.push({
        name: club.name,
        image: club.image,
        path: "/clubs/" + club.id,
        detail:
          goal === "explore"
            ? group.label
            : detail.length > 105
              ? detail.slice(0, 102) + "…"
              : detail || group.label,
      });
      if (goal === "explore" || cards.length >= 3) break;
    }
    if (cards.length >= 3) break;
  }
  const intro =
    goal === "explore"
      ? "Bạn có thể bắt đầu từ điều mình muốn thử sau giờ học. Mình gợi ý vài hướng sau."
      : directions[goal].intro;
  const next = groups
    .filter((group) => group.key !== goal)
    .map((group) => group.label);
  const options =
    goal === "explore" || !cards.length
      ? next
      : [
          ...(goal === "quiet" ? ["Tự tin hơn"] : []),
          "Hoạt động của CLB đầu tiên",
          "CLB đầu tiên đang tuyển không?",
          ...(cards.length >= 2 ? ["So sánh hai CLB đầu tiên"] : []),
        ];
  return {
    answer: cards.length
      ? (previous === "quiet" && goal === "confidence"
          ? "Bạn có thể luyện tập trước với một nhóm nhỏ. "
          : "") + intro
      : "Mình chưa thấy CLB có thông tin phù hợp với hướng này. Bạn có thể thử một mục tiêu khác.",
    cards,
    clubIds,
    goal,
    choices: options,
    followUp: options.length
      ? goal === "explore" || !cards.length
        ? "Bạn muốn thử hướng nào trước?"
        : "Bạn muốn tìm hiểu thêm điều gì?"
      : undefined,
  };
}
