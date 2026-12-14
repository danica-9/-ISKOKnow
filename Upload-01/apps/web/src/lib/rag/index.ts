import "server-only";
import { getEnrollment, getSite, getVersion, listDocs, readable } from "../repo";
import type { Doc } from "../types";
import { BM25 } from "./bm25";
import { chunkDoc, type Chunk } from "./chunker";
import { cfg } from "./config";
import { embedChunks } from "./models";

export type Index = {
  chunks: Chunk[]; bm25: BM25; version: number; docs: Doc[]; email: string; topics: string[];
  vecs: Float32Array[] | null;
  /** resolves true once chunk embeddings are ready (false = semantic search unavailable) */
  semReady: Promise<boolean>;
};

/** Contacts, enrollment guide and program pages are searchable too (same content the old engine indexed). */
export async function virtualDocs(): Promise<Pick<Doc, "id" | "title" | "text">[]> {
  const s = await getSite(), e = await getEnrollment(), c = s.contacts;
  const out = [{ id: "site-contacts", title: `${s.branding.unitName || "Program"} Contacts`, text: `Program Chair: ${c.chair}.\nEmail: ${c.emails.join(", ")}.\nPhone: ${c.phone}.\nFacebook page: ${c.facebook}` }];
  if (e.steps.length || e.sections.length) {
    const parts = e.intro ? [e.intro] : [];
    e.steps.forEach((x, i) => parts.push(`Step ${i + 1}: ${x.title}: ${x.text}`));
    e.sections.forEach((x) => parts.push(`${x.title}:\n` + x.items.map((it, n) => `${n + 1}. ${it}`).join("\n") + (x.note ? `\n${x.note}` : "")));
    out.push({ id: "site-enrollment", title: "Enrollment Guide", text: parts.join("\n\n") + (e.link.url ? "\nApply here: " + e.link.url : "") });
  }
  for (const p of s.programs) {
    const parts = [`${p.name} (${p.short}). ${p.intro}`, "Specializations: " + p.specializations.join(", ") + "."];
    const tot = p.groups.reduce((a, g) => a + (+g.units || 0), 0);
    if (tot) parts.push(`Total units: ${tot}.`);
    p.groups.forEach((g) => parts.push(`${g.name} (${g.units || 0} units): ${g.subjects.join("; ")}.`));
    out.push({ id: "site-" + p.id, title: `${p.short} Program`, text: parts.join("\n\n") });
  }
  return out;
}

let cache: Index | null = null;
let building: { version: number; promise: Promise<Index> } | null = null;
export async function getIndex(): Promise<Index> {
  if (cache && cache.version === getVersion()) return cache;
  const version = getVersion();
  if (building?.version === version) return building.promise;
  const promise = buildIndex(version);
  building = { version, promise };
  try { return await promise; }
  finally { if (building?.promise === promise) building = null; }
}
async function buildIndex(version: number): Promise<Index> {
  const docs = await listDocs(), site = await getSite();
  const chunks: Chunk[] = [];
  for (const d of [...docs, ...(await virtualDocs())]) chunks.push(...chunkDoc(d.id, d.title, readable(d.text)));
  const ix: Index = {
    chunks, bm25: new BM25(chunks), version, docs, topics: [...new Set(chunks.map((c) => c.title))],
    email: site.contacts.emails[0] || "the Program Chair", vecs: null, semReady: Promise.resolve(false),
  };
  if (cfg.semanticOn()) {
    ix.semReady = embedChunks(chunks.map((c) => c.text)).then((v) => { ix.vecs = v; return !!v; }).catch(() => false);
  }
  if (version === getVersion()) cache = ix;
  return ix;
}
