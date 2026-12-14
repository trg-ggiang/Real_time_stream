import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const collection = JSON.parse(
  await readFile(
    new URL('./community-posts-202612.json', import.meta.url),
    'utf8',
  ),
);
const ids = Object.keys(collection);
const note =
  'Dữ liệu mô phỏng uniCircle 202612. Duyệt tự động theo cấu hình dữ liệu mẫu.';
const hash = (s) =>
  createHash('sha256')
    .update('community-posts-202612:' + s)
    .digest('hex');
function postId(key) {
  const h = hash(key);
  return [
    h.slice(0, 8),
    h.slice(8, 12),
    '5' + h.slice(13, 16),
    'a' + h.slice(17, 20),
    h.slice(20, 32),
  ].join('-');
}
const ordered = [...ids].sort((a, b) => hash(a).localeCompare(hash(b)));
const plan = ordered
  .flatMap((club_id, i) => {
    const { entries } = collection[club_id];
    return entries
      .map(([title, summary, content], index) => ({
        post_id: postId(club_id + '/' + index),
        club_id,
        title,
        summary,
        content,
        visibility: 'public',
      }))
      .sort((a, b) => a.post_id.localeCompare(b.post_id))
      .map((item, j) => ({ ...item, pending: j < (i % 2 ? 3 : 2) }));
  })
  .sort((a, b) => hash(a.post_id).localeCompare(hash(b.post_id)));
assert.equal(ids.length, 20);
assert.equal(plan.length, 200);
assert.equal(plan.filter((x) => x.pending).length, 50);
for (const k of ['post_id', 'title', 'summary', 'content'])
  assert.equal(new Set(plan.map((x) => x[k])).size, 200);
assert(
  plan.every(
    (x) =>
      x.content.length > 65 && x.summary.length >= 10 && x.title.length < 150,
  ),
);
const apply = process.argv.includes('--apply');
process.loadEnvFile('backend/.env');
const db = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
);
async function check(query) {
  const { error, data } = await query;
  if (error) throw Error(error.message);
  return data;
}
const clubs = await check(
  db.from('public_clubs').select('club_id,name,cover_url').in('club_id', ids),
);
const chairs = await check(
  db
    .from('club_memberships')
    .select('club_id,user_id')
    .eq('role', 'chairperson')
    .eq('status', 'active')
    .in('club_id', ids),
);
const activities = await check(
  db
    .from('public_club_activities')
    .select('club_id,title,cover_url')
    .in('club_id', ids),
);
const owners = new Map();
for (const id of ids) {
  const chair = chairs.filter((x) => x.club_id === id);
  assert.equal(chair.length, 1);
  owners.set(id, chair[0].user_id);
  assert.equal(clubs.find((x) => x.club_id === id)?.name, collection[id].name);
}
function cover(row) {
  const words = (s) =>
    s
      .toLocaleLowerCase('vi')
      .match(/[\p{L}0-9]+/gu)
      .filter(
        (w) =>
          ![
            'một',
            'và',
            'cho',
            'để',
            'với',
            'bằng',
            'của',
            'trong',
            'khi',
            'từ',
            'là',
            'lại',
            'làm',
            'cùng',
            'hai',
            'về',
            'những',
            'đầu',
            'tiên',
            'buổi',
            'tại',
            'ngày',
            'sau',
            'cách',
            'trên',
            'vào',
            'mới',
            'bạn',
            'có',
            'ra',
            'đi',
            'mỗi',
            'thử',
            'nhóm',
            'nhỏ',
          ].includes(w),
      );
  const terms = new Set(words(row.title));
  const best = activities
    .filter((a) => a.club_id === row.club_id && a.cover_url)
    .map((a) => ({
      ...a,
      score: words(a.title).filter((w) => terms.has(w)).length,
    }))
    .sort((a, b) => b.score - a.score)[0];
  return best?.score >= 2
    ? best.cover_url
    : clubs.find((c) => c.club_id === row.club_id).cover_url;
}
async function fetchPosts() {
  const result = [];
  for (let offset = 0; offset < plan.length; offset += 40) {
    const keys = plan.slice(offset, offset + 40).map((row) => row.post_id);
    result.push(
      ...(await check(
        db
          .from('club_posts')
          .select(
            'post_id,club_id,title,content,summary,author_id,publication_status,visibility',
          )
          .in('post_id', keys),
      )),
    );
  }
  return result;
}
const before = await fetchPosts();
const fresh = [];
for (const { pending, ...row } of plan) {
  const existing = before.find((x) => x.post_id === row.post_id);
  if (existing) {
    for (const key of ['title', 'summary', 'content', 'club_id', 'visibility'])
      assert.equal(existing[key], row[key]);
    assert.equal(existing.author_id, owners.get(row.club_id));
  } else {
    assert(!before.some((x) => x.title === row.title));
    fresh.push({
      ...row,
      publication_status: 'draft',
      cover_url: cover(row),
      author_id: owners.get(row.club_id),
    });
  }
}
console.log({
  apply,
  clubs: ids.length,
  insert: fresh.length,
  public: 150,
  pending: 50,
});
// Only transition the rows created by this run. Never reopen or approve a
// draft edited later by a club member.
if (!apply || !fresh.length) process.exit(0);
assert.equal(
  fresh.length,
  plan.length,
  'A partial import already exists. Check it before writing again.',
);
if (fresh.length) await check(db.from('club_posts').insert(fresh));
const planned = new Map(plan.map((p) => [p.post_id, p]));
const current = (await fetchPosts()).filter((x) => planned.has(x.post_id));
for (const id of ordered) {
  const group = current.filter((x) => x.club_id === id);
  const drafts = group
    .filter((x) => x.publication_status === 'draft')
    .map((x) => x.post_id);
  if (drafts.length)
    await check(
      db
        .from('club_posts')
        .update({
          publication_status: 'pending_review',
          submitted_at: new Date().toISOString(),
        })
        .eq('club_id', id)
        .eq('publication_status', 'draft')
        .in('post_id', drafts),
    );
}
const queue = ordered.slice();
async function publish() {
  while (queue.length) {
    const id = queue.shift();
    const keys = plan
      .filter((x) => x.club_id === id && !x.pending)
      .map((x) => x.post_id);
    const now = new Date().toISOString();
    await check(
      db
        .from('club_posts')
        .update({
          publication_status: 'published',
          published_at: now,
          reviewed_by: owners.get(id),
          reviewed_at: now,
          review_note: note,
        })
        .eq('club_id', id)
        .eq('publication_status', 'pending_review')
        .in('post_id', keys),
    );
  }
}
await Promise.all([publish(), publish(), publish()]);
const final = (await fetchPosts()).filter((x) => planned.has(x.post_id));
assert.equal(final.length, 200);
for (const row of final)
  assert.equal(
    row.publication_status,
    planned.get(row.post_id).pending ? 'pending_review' : 'published',
  );
const visible = await check(
  db.from('public_club_posts').select('post_id,club_id'),
);
assert.equal(visible.filter((x) => planned.has(x.post_id)).length, 150);
assert(!visible.some((x) => planned.get(x.post_id)?.pending));
console.log({ publicTotal: visible.length, verified: final.length });
