import { cfg } from "./config";

export type Chunk = { id: string; doc: string; title: string; section: string; text: string; body: string };

/** A line that looks like a section heading: "Section 14. ...", "14.2 ...", "II. Parts of ...", "# Heading". */
const HEAD = /^(#{1,4}\s+.+|section\s+\d+[.:]?\s+.{3,90}|\d{1,2}(\.\d{1,2})*\.?\s+[A-Z][^.]{2,80}|[IVX]{1,5}\.\s+[A-Z][^.]{2,90})$/;
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Break a very long paragraph on sentence ends so no chunk is huge. */
function splitLong(p: string, max: number): string[] {
  if (words(p) <= max) return [p];
  const sents = p.split(/(?<=[.!?])\s+(?=[A-Z0-9“"(•])/);
  const out: string[] = []; let cur: string[] = [];
  for (const s of sents) { cur.push(s); if (words(cur.join(" ")) >= max * 0.7) { out.push(cur.join(" ")); cur = []; } }
  if (cur.length) out.push(cur.join(" "));
  return out;
}

/**
 * Section-aware chunks of about cfg.chunkWords words. The nearest heading travels with every chunk
 * (so "Section 14" or "Binding" stays attached to its text) and the last paragraph is repeated as overlap.
 */
export function chunkDoc(docId: string, title: string, text: string): Chunk[] {
  const out: Chunk[] = [];
  let section = "", buf: string[] = [], n = 0, bufSection = "";
  const flush = () => {
    if (!buf.length) return;
    const body = buf.join("\n\n").trim();
    out.push({ id: `${docId}#${n++}`, doc: docId, title, section: bufSection, body, text: `${title}${bufSection ? " — " + bufSection : ""}\n${body}` });
    const last = buf[buf.length - 1];
    buf = words(last) <= 60 && !HEAD.test(last.trim()) ? [last] : [];
    bufSection = section;
  };
  for (const raw of text.split(/\n\s*\n/)) {
    for (const para of splitLong(raw.trim(), cfg.chunkMaxWords)) {
      if (!para) continue;
      const first = para.split("\n")[0].trim();
      if (HEAD.test(first) && first.length < 110) section = first.replace(/^#+\s*/, "").slice(0, 90);
      if (!buf.length) bufSection = section;
      buf.push(para);
      if (words(buf.join(" ")) >= cfg.chunkWords) flush();
    }
  }
  if (buf.length && (out.length === 0 || words(buf.join(" ")) > 60 || buf.length > 1)) flush();
  return out;
}
