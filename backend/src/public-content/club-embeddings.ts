import { createHash } from "node:crypto";
import type { SupabaseService } from "../supabase/supabase.service";
const model = "models/gemini-embedding-2";
const dimensions = 768;

function unit(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length !== dimensions || !raw.every(Number.isFinite)) {
    throw new Error("Invalid embedding");
  }
  const norm = Math.hypot(...raw);
  if (!norm || !Number.isFinite(norm)) throw new Error("Invalid embedding norm");
  return raw.map(value => value / norm);
}

export async function embed(texts: string[], key: string, signal: AbortSignal) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/${model}:batchEmbedContents`, {
    method: "POST",
    signal,
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: texts.map(text => ({
        model, content: { parts: [{ text }] }, outputDimensionality: dimensions,
      })),
    }),
  });
  if (!response.ok) throw new Error("Embedding request failed: HTTP " + response.status);
  const { embeddings } = await response.json();
  if (!Array.isArray(embeddings) || embeddings.length !== texts.length) throw new Error("Incomplete batch");
  return embeddings.map(row => unit(row.values));
}

export class ClubEmbeddings {
  // Cache only public documents. A changed profile or activity changes the key.
  private readonly documents = new Map<string, Promise<number[]>>();

  constructor(private readonly db?: SupabaseService) {}

  private async load(batch: string[], ids: string[], key: string, signal: AbortSignal) {
    const hashes = batch.map(text => createHash("sha256").update(text).digest("hex"));
    const vectors = new Map<number, number[]>();
    let writable = false;
    if (this.db && ids.length) {
      try {
        const { data, error } = await this.db.client.from("club_embeddings")
          .select("club_id,content_hash,embedding").eq("model", model).in("club_id", ids)
          .abortSignal(AbortSignal.timeout(1500));
        writable = !error;
        for (const row of data ?? []) {
          const i = ids.indexOf(row.club_id);
          if (i >= 0 && hashes[i] === row.content_hash) {
            vectors.set(i, unit(typeof row.embedding === "string" ? JSON.parse(row.embedding) : row.embedding));
          }
        }
      } catch { /* Cache is optional while the migration is pending. */ }
    }
    const missing = batch.map((_, i) => i).filter(i => !vectors.has(i));
    if (missing.length) {
      const fresh = await embed(missing.map(i => batch[i]), key, signal);
      missing.forEach((i, j) => vectors.set(i, fresh[j]));
      if (this.db && writable) {
        const rows = missing.map(i => ({
          club_id: ids[i], model, content_hash: hashes[i], embedding: vectors.get(i),
          updated_at: new Date().toISOString(),
        }));
        try {
          const { error } = await this.db.client.from("club_embeddings").upsert(rows)
            .abortSignal(AbortSignal.timeout(1800));
          if (error) console.warn("Club vector cache write failed", error.code);
        } catch { console.warn("Club vector cache unavailable"); }
      }
    }
    return batch.map((_, i) => vectors.get(i)!);
  }

  private vectors(texts: string[], key: string, ids: string[]) {
    const missing = [...new Set(texts.filter(text => !this.documents.has(text)))];
    const signal = AbortSignal.timeout(6500);
    for (let start = 0; start < missing.length; start += 50) {
      const batch = missing.slice(start, start + 50);
      const pending = this.load(batch, ids.length ? batch.map(text => ids[texts.indexOf(text)]) : [], key, signal);
      batch.forEach((text, index) => {
        const vector = pending.then(rows => rows[index]).catch(error => {
          if (this.documents.get(text) === vector) this.documents.delete(text);
          throw error;
        });
        this.documents.set(text, vector);
      });
    }
    const result = Promise.all(texts.map(text => this.documents.get(text)!));
    while (this.documents.size > 576) this.documents.delete(this.documents.keys().next().value!);
    return result;
  }

  async scores(query: string, texts: string[], ids: string[] = []): Promise<number[] | null> {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key || !texts.length) return null;
    try {
      const [[q], docs] = await Promise.all([
        embed([query], key, AbortSignal.timeout(6500)), this.vectors(texts, key, ids),
      ]);
      // Dot product of unit vectors equals cosine similarity.
      return docs.map(doc => doc.reduce((sum, value, i) => sum + value * q[i], 0));
    } catch {
      return null;
    }
  }
}
