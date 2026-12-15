// Manual, uses public Supabase data and Gemini quota. No database writes.
// From backend after build: node --env-file=.env test/evaluate-club-search.cjs
const { ClubSearchService } = require("../dist/public-content/club-search.service");
const { embed } = require("../dist/public-content/club-embeddings");
const { PublicContentService } = require("../dist/public-content/public-content.service");
const { SupabaseService } = require("../dist/supabase/supabase.service");
const { ConfigService } = require("@nestjs/config");

// Manually labelled targets for this demo catalog. Never used for ranking.
const cases = [
  ["Khung Hình","chụp ảnh","ghi lại cuộc sống qua ống kính","chỉnh màu Lightroom"],
  ["Điện ảnh","điện ảnh","làm phim ngắn","tôi thích dựng phim"],
  ["Guitar","guitar","đàn ghi ta","tập hợp âm guitar"],
  ["Đá bóng|AE siêu nhân","Tôi thích đá bóng","bóng đá","football"],
  ["Cầu lông","cầu lông","badminton","đánh cầu lông"],
  ["Nhịp Chân","chạy bộ","marathon","chạy đường dài"],
  ["Tranh biện","tranh biện","debate","tập phản biện"],
  ["Mầm Xanh","môi trường","sống xanh","giảm rác thải nhựa"],
  ["Mở Trang","đọc sách","đọc tiểu thuyết","văn hóa đọc"],
  ["Mỹ thuật","mỹ thuật","học vẽ","hội họa"],
  ["Ô Vuông","cờ vua","chess","chiếu hết đối phương"],
  ["Mã Mở","lập trình","coding","viết phần mềm"],
  ["Tiếng Anh","tiếng Anh","english","giao tiếp tiếng Anh"],
  ["tiếng Pháp","tiếng Pháp","french","học tiếng Pháp"],
  ["Trí tuệ nhân tạo","trí tuệ nhân tạo","machine learning","deep learning"],
  ["HUROS","robotics","chế tạo robot","robot tự hành"],
  ["","địa chất","phẫu thuật tim"],
];
async function main() {
  const db = new SupabaseService(new ConfigService());
  const live = new ClubSearchService(new PublicContentService(db), db);
  const [clubs, activities] = await Promise.all([live.catalog("clubs"),live.catalog("activities")]);
  const labels = await live.categories(clubs.map(c=>c.club_id));
  const rows = cases.flatMap(([target,...queries]) => {
    const expected = target ? target.split("|").map(name => {
      const hits = clubs.filter(c => c.name.includes(name));
      if (hits.length !== 1) throw new Error("Update evaluation fixture for " + name);
      return hits[0].name;
    }) : [];
    return queries.map(query => ({query,expected}));
  });
  const engine = new ClubSearchService({list:async kind=>({items:kind==="clubs"?clubs:activities,hasMore:false})});
  engine.categories = async () => labels;
  const batch = texts=>embed(texts,process.env.GEMINI_API_KEY,AbortSignal.timeout(30000));
  const queries = await batch(rows.map(r=>r.query));
  let vectors, scores;
  engine.embeddings.scores = async (q, texts) => {
    vectors ??= await batch(texts);
    const query = queries[rows.findIndex(r=>r.query===q)];
    scores = vectors.map(v=>v.reduce((sum,x,i)=>sum+x*query[i],0));
    return scores;
  };
  let unavailable=0;
  const interpret=engine.interpret.bind(engine);
  engine.interpret=async q=>{const intent=await interpret(q); if(!intent) unavailable++; return intent;};
  const keyword = new ClubSearchService(engine.content);
  keyword.categories = engine.categories;
  keyword.embeddings.scores = async ()=>null;
  keyword.interpret = async ()=>null;
  for(const row of rows){
    row.keyword=(await keyword.search(row.query)).items.map(c=>c.name);
    row.hybrid=(await engine.search(row.query)).items.map(c=>c.name);
    row.cosine=clubs.map((c,i)=>[c.name,scores[i]]).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]);
  }
  const positive = rows.filter(r=>r.expected.length);
  const avg=f=>+(positive.reduce((n,r)=>n+f(r),0)/positive.length).toFixed(3);
  for(const k of ["keyword","cosine","hybrid"]){
    const hits=r=>r[k].filter(n=>r.expected.includes(n)).length;
    console.log(k,{top1:avg(r=>Number(r.expected.includes(r[k][0]))),precision3:avg(r=>hits(r)/3),recall3:avg(r=>hits(r)/r.expected.length),emptyCorrect:rows.filter(r=>!r.expected.length&&!r[k].length).length});
  }
  console.log("categories",labels.size,"intent failures",unavailable);
  console.log("Hybrid misses",positive.filter(r=>!r.expected.includes(r.hybrid[0])).map(r=>r.query));
}
main().catch(e=>{console.error(e.name,e.message.slice(0,100));process.exitCode=1;});
