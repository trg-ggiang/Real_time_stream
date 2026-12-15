// Pure display and search helpers shared with the web client. Stop applying an alias when the approved name changes.
const aliases = [
  ["345d985e-172d-5a6a-a5a0-921de22ddbf6", "CLB Nhiếp ảnh Khung Hình", "RMIT Photography Club"],
  ["dd2c5774-6579-541f-a7de-3eb8544b9f2e", "CLB Chạy bộ Nhịp Chân", "HUST Runners Club"],
  ["62c64fb9-f8d5-51df-add6-c5daf06b8e21", "CLB Đọc sách Mở Trang", "CLB Sách và Hành động FTU2 (BAAC)"],
  ["0635f6ba-e2b4-5a7d-ae28-13fb1ef4cf62", "CLB Tranh biện Góc Nhìn", "CLB Tranh biện Bách khoa"],
  ["a29b2f85-fb1c-5a45-af91-370f5086b838", "CLB Cờ vua Ô Vuông", "CLB Cờ vua Đại học Thành Đô"],
  ["49b1f6a6-276a-52a8-a243-cabf345da44e", "CLB Điện ảnh Góc Máy", "RMIT Cineverse Club"],
  ["06cf1064-72cd-5db3-a28c-86e5251fcc8b", "CLB Môi trường Mầm Xanh", "RMIT Green Generation Club"],
  ["8e546147-0af4-5823-ad8a-687991d9cc0c", "CLB Mỹ thuật Sắc Màu", "Fairy Art Club (FAC) - Đại học CMC"],
  ["efbc8168-9512-5939-afba-2039953c1c7a", "CLB Lập trình Mã Mở", "Information Technology Club - FPT Quy Nhơn"],
  [
    "13c0b29b-225d-4514-87b6-5fcc395b6ff8",
    "AE 18",
    "CLB Kỹ năng và Tổ chức Sự kiện",
  ],
  [
    "5f3dd2a2-7f93-44d1-8a86-80af39fc5d05",
    "Đá bóng",
    "CLB Bóng đá Sân Cỏ Xanh",
  ],
  [
    "796108d9-8a5a-431e-8d10-8be9541c8846",
    "AE siêu nhân",
    "CLB Bóng đá Sinh viên Đoàn Kết",
  ],
] as const;

export function clubDisplayName(id: string, name?: string | null) {
  return (
    aliases.find(([key, original]) => key === id && original === name)?.[2] ??
    name ??
    ""
  );
}

export function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

// Short fragments inside a word are noise, e.g. "ai" in "Fairy".
export function nameMatch(name: string, query: string) {
  const text = normalize(name);
  const term = normalize(query);
  if (!term) return 0;
  if (text === term) return 1;
  if ((" " + text + " ").includes(" " + term + " ")) return 0.9;
  if ((" " + text).includes(" " + term)) return 0.75;
  // Initials of the leading words, e.g. Information Technology Club → IT.
  if (/^[a-z]{2,4}$/.test(term)) {
    const initials = text.replace(/^clb /, "").split(" ").map(word => word[0]).join("");
    if (initials.startsWith(term)) return 0.8;
  }
  return term.length >= 4 && text.includes(term) ? 0.1 : 0;
}

export function matchingAliases(query: string) {
  const term = query.trim().toLocaleLowerCase("vi");
  return aliases.filter(([, original, alias]) =>
    nameMatch(alias, term) > 0 && !original.toLocaleLowerCase("vi").includes(term));
}
