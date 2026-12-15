const initialsMarks = new Set([
  "0635f6ba", "06cf1064", "345d985e", "49b1f6a6", "62c64fb9", "8e546147",
  "a29b2f85", "dd2c5774", "efbc8168", "467129b8", "57d07c58", "bc78f977",
  "14c734d8", "0c5f7349", "13c0b29b", "5f3dd2a2", "796108d9",
]);

const replacedLegacyMarks = new Set(["13c0b29b", "5f3dd2a2", "796108d9"]);

export function clubLogo(item: { club_id: string; logo_url?: string | null }) {
  const key = item.club_id.slice(0, 8);
  if (item.logo_url && !(replacedLegacyMarks.has(key) && item.logo_url.startsWith("https://imgs.search.brave.com/"))) {
    return item.logo_url;
  }
  return initialsMarks.has(key) ? `/images/club-marks/${key}.webp` : undefined;
}
