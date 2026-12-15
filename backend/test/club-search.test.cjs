const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  ClubSearchService,
} = require("../dist/public-content/club-search.service");

process.env.GEMINI_API_KEY = "test";
process.env.CLUB_SEARCH_AI_MODEL = "gemini-test";

const clubs = [
  { club_id: "r", name: "CLB Robot", summary: "Thực hành lập trình nhúng" },
  {
    club_id: "c",
    name: "Đội Robotics thi đấu",
    summary: "Huấn luyện cho cuộc thi",
  },
  { club_id: "m", name: "CLB Âm nhạc", summary: "Tập đàn" },
];
const service = () =>
  new ClubSearchService({
    list: async (kind) => ({
      items:
        kind === "clubs"
          ? clubs
          : [{ club_id: "r", title: "Workshop robot tự hành" }],
      hasMore: false,
    }),
  });

test("giữ tìm kiếm từ khóa khi HTTP model lỗi và lấy lý do từ hoạt động công khai", async (t) => {
  t.mock.method(globalThis, "fetch", async () => ({ ok: false }));
  const result = await service().search("robot");
  assert.equal(result.mode, "keyword");
  assert.deepEqual(
    result.items.map((item) => item.clubId),
    ["r", "c"],
  );
  assert.equal(result.items[0].evidence, "Workshop robot tự hành");
});

test("lọc sở thích bị phủ định và chỉ trả metadata có thật", async (t) => {
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  include: ["robotics", "lập trình nhúng"],
                  exclude: ["thi đấu"],
                }),
              },
            ],
          },
        },
      ],
    }),
  }));
  const result = await service().search(
    "Mình thích robot nhưng không muốn thi đấu",
  );
  assert.equal(result.mode, "ai");
  assert.deepEqual(
    result.items.map((item) => item.clubId),
    ["r"],
  );
});

test("không gợi ý khi không khớp dữ liệu", async (t) => {
  t.mock.method(globalThis, "fetch", async () => ({ ok: false }));
  assert.deepEqual((await service().search("địa chất")).items, []);
});

test("cosine tìm đúng dù không trùng từ, dùng lại vector CLB cho truy vấn mới", async (t) => {
  const batches = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.match(url, /batchEmbedContents$/);
    const { requests } = JSON.parse(init.body);
    batches.push(requests.length);
    const embeddings = requests.map((_, i) => {
      const values = Array(768).fill(0);
      values[i] = 3;
      return { values };
    });
    return { ok: true, json: async () => ({ embeddings }) };
  });
  const engine = service();
  for (const query of ["máy tự hành", "thiết kế cánh tay cơ khí"]) {
    const result = await engine.search(query);
    assert.equal(result.mode, "ai");
    assert.deepEqual(
      result.items.map((item) => item.clubId),
      ["r"],
    );
  }
  assert.deepEqual(batches, [1, 3, 1]);
});

test("vector hỏng không làm kẹt cache hoặc tách ảnh thành tiếng Anh", async (t) => {
  let documents = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (JSON.parse(init.body).requests?.length === 3) documents++;
    return { ok: true, json: async () => ({ embeddings: [{ values: [0] }] }) };
  });
  const engine = service();
  assert.deepEqual(await engine.search("chụp ảnh"), {
    mode: "keyword",
    items: [],
  });
  assert.equal((await engine.search("robot")).items[0].clubId, "r");
  assert.equal(documents, 2);
});

test("reuses persisted vectors across restarts and refreshes changed text", async (t) => {
  const { ClubEmbeddings } = require("../dist/public-content/club-embeddings");
  let rows = [];
  const table = {
    select() {
      return this;
    },
    eq() {
      return this;
    },
    in() {
      return this;
    },
    upsert(data) {
      rows = data;
      return this;
    },
    async abortSignal() {
      return { data: rows };
    },
  };
  const db = { client: { from: () => table } };
  const api = t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    json: async () => ({ embeddings: [{ values: Array(768).fill(1) }] }),
  }));
  const run = (text) =>
    new ClubEmbeddings(db).scores("query", [text], ["club"]);
  await run("first");
  assert.equal(api.mock.callCount(), 2);
  assert.equal(rows[0].embedding.length, 768);
  assert.equal(JSON.stringify(rows).includes("query"), false);
  await run("first");
  assert.equal(api.mock.callCount(), 3);
  await run("edited");
  assert.equal(api.mock.callCount(), 5);
});

test("category can supply an exact match even when the profile is sparse", async (t) => {
  t.mock.method(globalThis, "fetch", async () => ({ ok: false }));
  const engine = service();
  engine.categories = async () => new Map([["r", ["Kỹ thuật"]]]);
  assert.deepEqual(
    (await engine.search("Kỹ thuật")).items.map((item) => item.clubId),
    ["r"],
  );
});

test("short terms match word starts, not inside Fairy or RMIT", () => {
  const {
    nameMatch,
    matchingAliases,
  } = require("../dist/public-content/club-names");
  assert.equal(nameMatch("Fairy Art Club", "AI"), 0);
  assert.equal(nameMatch("RMIT", "IT"), 0);
  assert.ok(nameMatch("Information Technology Club", "IT") > 0);
  assert.equal(matchingAliases("ai").length, 0);
  assert.equal(matchingAliases("RMIT").length, 3);
  assert.equal(matchingAliases("Art").length, 1);
  assert.equal(nameMatch("Nhiếp ảnh", "nhiep anh"), 1);
  assert.ok(nameMatch("Photography", "Photo") > 0);
});
test("exact names win, alias prefixes suppress unrelated semantic noise", async () => {
  const engine = new ClubSearchService({
    list: async (kind) => ({
      items:
        kind === "clubs"
          ? [
              {
                club_id: "345d985e-172d-5a6a-a5a0-921de22ddbf6",
                name: "CLB Nhiếp ảnh Khung Hình",
              },
              { club_id: "p", name: "Photo" },
              { club_id: "f", name: "Football" },
            ]
          : [],
      hasMore: false,
    }),
  });
  engine.embeddings.scores = async () => [0.61, 0.35, 0.66];
  const result = await engine.search("Photo");
  assert.deepEqual(
    result.items.map((item) => item.name),
    ["Photo", "CLB Nhiếp ảnh Khung Hình"],
  );
});

test("assistant combines intent, embeddings and exclusions without matching Fairy for AI", async () => {
  const engine = service();
  engine.interpret = async () => ({
    include: ["ai", "tri tue nhan tao"],
    subject: "AI",
    exclude: ["bong da"],
  });
  engine.embeddings.scores = async (query) => {
    assert.equal(query, "AI");
    return [0.726, 0.697, 0.44];
  };
  const rows = [
    { club_id: "a", name: "Trí tuệ nhân tạo", summary: "Nghiên cứu AI" },
    { club_id: "b", name: "Bóng đá" },
    { club_id: "f", name: "Fairy Art Club" },
  ];
  const result = await engine.search(
    "tôi thích AI thì vào clb nào",
    undefined,
    rows,
  );
  assert.deepEqual(
    result.items.map((i) => i.clubId),
    ["a"],
  );
});
test("quota fallback uses explicit evidence, not conversational filler", async () => {
  const engine = service();
  engine.interpret = async () => null;
  engine.embeddings.scores = async () => null;
  const rows = [
    { club_id: "a", name: "Trí tuệ nhân tạo", summary: "Nghiên cứu AI" },
    { club_id: "b", name: "Bóng đá", summary: "Tôi thích bóng đá" },
    { club_id: "f", name: "Fairy Art Club" },
  ];
  const result = await engine.search(
    "tôi thích AI thì vào clb nào",
    undefined,
    rows,
  );
  assert.deepEqual(
    result.items.map((i) => i.clubId),
    ["a"],
  );
});

test("first year is not keyword evidence for a club with student in its name", async () => {
  const engine = service();
  engine.interpret = async () => null;
  engine.embeddings.scores = async () => null;
  const result = await engine.search(
    "Mình là sinh viên năm nhất và mình thích AI",
    undefined,
    [
      { club_id: "a", name: "Trí tuệ nhân tạo", summary: "Nghiên cứu AI" },
      { club_id: "b", name: "CLB Bóng đá Sinh viên Đoàn Kết" },
    ],
    true,
  );
  assert.deepEqual(
    result.items.map((i) => i.clubId),
    ["a"],
  );
});
