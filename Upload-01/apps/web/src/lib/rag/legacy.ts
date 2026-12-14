import "server-only";
import { listDocs, getVersion } from "../repo";
import { virtualDocs } from "./index";

/**
 * The previous retrieval engine (120-word chunks + TF-IDF), kept ONLY so the evaluation can compare old vs new
 * on identical questions. It is not used to answer students.
 */
const STOP = new Set(("the a an of to in on for and or is are was were what how do does did i my me can you your be at by with about it this that there any if " +
  "ang ng sa na ko ba ano paano ay mga po at para kung ito yung yun mo namin natin pwede may meron ba sino saan kailan who where when which tell").split(" "));
const SYN: Record<string, string> = {
  magkano: "tuition fee cost", bayad: "fee tuition", presyo: "tuition fee", cost: "tuition fee", price: "tuition fee",
  kailangan: "requirement", requirements: "requirement", papeles: "document requirement", dokumento: "document",
  "mag-enroll": "enroll", enrol: "enroll", enrolment: "enroll", magenroll: "enroll", "mag-apply": "apply admission", magapply: "apply admission",
  apply: "admission application", application: "admission application", loa: "leave absence", leave: "leave absence",
  grad: "graduation", graduate: "graduation", magtapos: "graduation", tesis: "thesis", dissertation: "thesis", advisor: "adviser",
  doctorate: "phd doctor", doctoral: "phd doctor", masters: "master ms", masteral: "master ms", email: "email contact", tawag: "phone contact",
  number: "phone contact", contact: "contact email phone", gwa: "weighted average", grade: "grade retention", chair: "chair contact",
  dean: "dean contact", head: "chair contact",
};
const tok = (s: string) => (s.toLowerCase().match(/[a-z0-9]+/g) || []).map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));
type C = { doc: string; title: string; text: string; tf: Map<string, number> };
type Ix = { chunks: C[]; idf: Map<string, number>; v: number };
let cache: Ix | null = null;

async function build(): Promise<Ix> {
  if (cache && cache.v === getVersion()) return cache;
  const chunks: C[] = [];
  for (const d of [...(await listDocs()), ...(await virtualDocs())]) {
    let buf: string[] = [];
    const push = () => {
      const text = buf.join("\n\n"), tf = new Map<string, number>();
      for (const w of tok(d.title + " " + text)) tf.set(w, (tf.get(w) || 0) + 1);
      chunks.push({ doc: d.id, title: d.title, text, tf }); buf = [];
    };
    for (const para of d.text.split(/\n\s*\n/)) { buf.push(para); if (buf.reduce((n, b) => n + b.split(/\s+/).length, 0) > 120) push(); }
    if (buf.length) push();
  }
  const df = new Map<string, number>();
  chunks.forEach((c) => c.tf.forEach((_, w) => df.set(w, (df.get(w) || 0) + 1)));
  const n = Math.max(chunks.length, 1), idf = new Map<string, number>();
  df.forEach((v, w) => idf.set(w, Math.log(1 + n / v)));
  return (cache = { chunks, idf, v: getVersion() });
}

export async function legacySearch(q: string, k = 5): Promise<{ doc: string; title: string; text: string }[]> {
  const ix = await build(), qs: string[] = [];
  for (const w of tok(q)) { if (STOP.has(w)) continue; qs.push(w, ...tok(SYN[w] || "").filter((x) => !STOP.has(x))); }
  return ix.chunks
    .map((c) => ({ c, s: qs.reduce((a, w) => a + (c.tf.get(w) ? (ix.idf.get(w) || 0) * (1 + Math.log(c.tf.get(w)!)) : 0), 0) }))
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, k).map((x) => x.c);
}
