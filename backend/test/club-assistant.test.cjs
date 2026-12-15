const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  ClubAssistantService,
} = require("../dist/public-content/club-assistant.service");
process.env.GEMINI_API_KEY = "test";
const clubs = [
  {
    club_id: "a",
    name: "HUROS Robotics",
    summary: "Thiết kế robot",
    contact_email: "hello@example.test",
  },
  { club_id: "b", name: "GVC Guitar", summary: "Học đàn" },
];
const service = () =>
  new ClubAssistantService({
    catalog: async () => clubs,
    model: new (require("../dist/public-content/club-model").ClubModel)(),
    search: async (term) => ({
      mode: "ai",
      items: [
        { clubId: term.toLowerCase() === "gvc" ? "b" : "a", supported: true },
      ],
    }),
  });
test("context can only reference published clubs", async () => {
  const s = service();
  const missing = await s.ask({
    question: "Liên hệ CLB này?",
    context: ["unknown"],
  });
  assert.deepEqual(missing.cards, []);
  const found = await s.ask({ question: "Liên hệ CLB này?", context: ["a"] });
  assert.match(found.answer, /hello@example/);
  assert.equal(found.cards[0].path, "/clubs/a");
});
test("quota failure still returns both public profiles and avoids repeat generation", async (t) => {
  const api = t.mock.method(globalThis, "fetch", async () => ({
    status: 429,
    ok: false,
  }));
  const s = service();
  const reply = await s.ask({ question: "So sánh HUROS và GVC" });
  assert.deepEqual(reply.clubIds, ["a", "b"]);
  assert.match(reply.answer, /Học đàn/);
  await s.ask({ question: "HUROS là gì?" });
  assert.equal(api.mock.callCount(), 1);
});
test("only retrieved profiles reach the model, repeat questions use cached replies", async (t) => {
  const api = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              {
                text: JSON.stringify({
                  picks: [{ id: "a", reason: "Bạn có thể thử HUROS." }],
                }),
              },
            ],
          },
        },
      ],
    }),
  );
  const s = service();
  for (let i = 0; i < 2; i++) {
    const reply = await s.ask({ question: "Tôi thích robot" });
    assert.equal(reply.answer, "HUROS Robotics — Bạn có thể thử HUROS.");
    assert.deepEqual(reply.clubIds, ["a"]);
  }
  assert.equal(api.mock.callCount(), 1);
  const body = api.mock.calls[0].arguments[1].body;
  assert.doesNotMatch(body, /hello@example|GVC Guitar/);
});
test("open campaigns use public accepting status and internal links", async () => {
  const s = service();
  const filters = [];
  const req = {
    select() {
      return this;
    },
    eq(...args) {
      filters.push(args);
      return this;
    },
    order() {
      return this;
    },
    limit() {
      return this;
    },
    abortSignal: async () => ({
      data: [
        {
          club_id: "a",
          campaign_id: "x",
          title: "Đợt 1",
          application_closes_at: "2027-01-20",
        },
      ],
    }),
  };
  s.db = {
    client: {
      from: (name) => {
        assert.equal(name, "public_recruitment_campaigns");
        return req;
      },
    },
  };
  const result = await s.ask({ question: "CLB nào đang tuyển thành viên?" });
  assert.deepEqual(filters, [["accepting_applications", true]]);
  assert.equal(result.cards[0].path, "/recruitments/x");
});

test("only validated selections appear in the answer and cards, with IDs deduplicated", async () => {
  const s = service();
  s.search.catalog = async () => [
    ...clubs,
    { club_id: "c", name: "Trí tuệ nhân tạo", summary: "Nghiên cứu AI" },
  ];
  s.search.search = async (term) => {
    assert.equal(term, "tôi thích AI thì vào clb nào");
    return {
      mode: "ai",
      items: [{ clubId: "a" }, { clubId: "c", supported: true }],
    };
  };
  s.search.model.json = async () => ({
    picks: [
      { id: "private", reason: "Lạ" },
      { id: "c", reason: "Nghiên cứu AI" },
      { id: "c", reason: "Lặp" },
    ],
  });
  const result = await s.ask({ question: "tôi thích ai thì vào clb nào" });
  assert.deepEqual(result.clubIds, ["c"]);
  assert.equal(result.answer, "Trí tuệ nhân tạo — Nghiên cứu AI");
  assert.deepEqual(
    result.cards.map((c) => c.path),
    ["/clubs/c"],
  );
});
test("empty reranking does not leak the initial candidates", async () => {
  const s = service();
  s.search.model.json = async () => ({ picks: [] });
  assert.deepEqual((await s.ask({ question: "địa chất" })).cards, []);
});
test("when generation fails, omit candidates backed only by a noisy vector", async () => {
  const s = service();
  s.search.search = async () => ({
    mode: "ai",
    items: [
      { clubId: "b", supported: false },
      { clubId: "a", supported: true },
    ],
  });
  s.search.model.json = async () => null;
  const result = await s.ask({ question: "robot" });
  assert.deepEqual(result.clubIds, ["a"]);
});

test("freshman exploration gives distinct public options without a model call", async () => {
  const s = service();
  s.search.catalog = async () => [
    { club_id: "a", name: "Tranh biện" },
    { club_id: "b", name: "Nhiếp ảnh" },
    { club_id: "c", name: "Chạy bộ" },
    { club_id: "d", name: "Đọc sách" },
  ];
  s.search.categories = async () => new Map();
  s.search.search = async () => assert.fail("unexpected model lookup");
  const r = await s.ask({
    question: "mình là sinh viên năm nhất thì có CLb nào phù hợp",
  });
  assert.equal(r.goal, "explore");
  assert.equal(new Set(r.clubIds).size, 3);
  assert.ok(r.choices.includes("Tự tin hơn"));
  const quiet = await s.ask({
    question: "mình là sinh viên năm nhất khá hướng nội",
  });
  assert.equal(quiet.goal, "quiet");
  const next = await s.ask({
    question: "Tự tin hơn",
    previousGoal: quiet.goal,
    context: quiet.clubIds,
  });
  assert.match(next.answer, /nhóm nhỏ/);
  assert.deepEqual(next.clubIds, ["a"]);
});
test("freshman status alone does not override interests or eligibility questions", () => {
  const { clearGoal } = require("../dist/public-content/club-guidance");
  assert.equal(clearGoal("minh la sinh vien nam nhat thich ai"), undefined);
  assert.equal(clearGoal("sinh vien nam nhat duoc tuyen khong"), undefined);
  assert.equal(clearGoal("minh chua biet nen chon clb nao"), "explore");
});
