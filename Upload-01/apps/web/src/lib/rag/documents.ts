import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { FILES_DIR, listDocs } from "../repo";
import type { Doc } from "../types";
import { choose, type Language } from "./language";
export type DocumentLink = { title: string; url: string };

// Read the current admin catalog on every request. Never guess filenames or link to absent files.
export async function availableDocuments(docs?: Doc[]) {
  const entries = await Promise.all((docs || await listDocs()).map(async d => {
    if (!d.file || d.file !== path.basename(d.file) || /[\\/]/.test(d.file)) return null;
    const stat = await fs.stat(path.join(FILES_DIR,d.file)).catch(()=>null);
    return stat?.isFile() ? { doc:d, link:{title:d.title,url:"/files/"+encodeURIComponent(d.file)} } : null;
  }));
  return entries.filter((e): e is NonNullable<typeof e> => e !== null);
}
const aliases: [RegExp,RegExp][] = [
  [/\b(?:loa|leave of absence|leave form|pansamantalang pagliban)\b/i,/leave-of-absence/],
  [/\b(?:preregistration|pre-registration|pre registration)\b/i,/preregistration/],
  [/\b(?:drop(?:ping)?|change of enrollment|changing|change (?:of )?schedule)\b/i,/changing-and-dropping/],
  [/\b(?:overload|additional (?:subject|unit))\b/i,/overload/],
  [/\b(?:add(?:ing)? (?:a )?subjects?|magdagdag|mag-?add)\b/i,/adding-of-subject/],
  [/\b(?:readmission|re-admission|returning student|pagbalik)\b/i,/readmission/],
  [/\b(?:completion|incomplete grade|inc form)\b/i,/completion-form/],
  [/\b(?:transcript|tor|credential|student clearance)\b/i,/student-credential/],
  [/\b(?:comprehensive|compre)\b/i,/comprehensive-examination/],
  [/\b(?:graduation|pagtatapos)\b/i,/graduation/],
  [/\b(?:shifting|shift|mag-?shift)\b/i,/shifting/],
  [/\b(?:id card|student id|lost id|replacement id|nawala.*id)\b/i,/replacement-of-id-card/],
  [/\b(?:name correction|correction of name|date of birth|birth date|pangalan|kapanganakan)\b/i,/correction-of-name/],
  [/\b(?:advis(?:er|or).*(?:certification|certificate))\b/i,/certification-form/],
  [/\b(?:editing|editor)\b/i,/editing-endorsement/],
  [/\b(?:thesis endorsement|thesis defense form|10t)\b/i,/10t-thesis/],
  [/\b(?:statistical|statistician)\b/i,/statistical-services/],
  [/\b(?:thesis|dissertation|research)\s+(?:and dissertation\s+)?(?:manual|guidelines?)\b/i,/thesis-and-dissertation-manual/],
];
export const documentIntent = (q:string) => /\b(?:download|file[s]?|forms?|documents?|dokumentong?|papeles|template[s]?|manual|pdf|docx|pahingi|pakibigay|pakisend|paki-send|makakuha|where (?:can|do) i get|send me|give me|copy of)\b/i.test(q);
export async function documentAnswer(q: string, lang: Language) {
  if (!documentIntent(q)) return null;
  // Admission requirements are a checklist, not a request to dump the unrelated forms catalog.
  if (/\b(?:admission|entrance|gsee|applicants?|apply|enroll(?:ment)?|mag-?apply|mag-?enroll)\b/i.test(q) && !/\b(?:download|send|give|copy|pahingi|pakisend|pakibigay|pdf|docx|form no)\b/i.test(q)) return null;
  const entries = await availableDocuments();
  const form = q.match(/\b(gs(?:r)?\s*)?form\s*(?:no\.?\s*)?0?(\d{1,2})\s*([at])?\b/i);
  const norm = (s:string) => s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  const nq = norm(q);
  const selected = entries.filter(({doc:d}) => {
    if (form) {
      const m = d.id.match(/^gs(r)?-form-no-0?(\d{1,2})([at])?-/);
      return !!m && Number(m[2])===Number(form[2]) && (m[3] || "") === (form[3] || "").toLowerCase() && (!form[1] || (form[1].toLowerCase().includes("gsr") === !!m[1]));
    }
    return nq.includes(norm(d.title)) || aliases.some(([words,id])=>words.test(q)&&id.test(d.id));
  });
  const generic = /^(?:(?:what|which|show|list|give|send|where|can|i|me|the|all|are|available|school|graduate|pup|gs|please|po|ano|ang|mga|na|may|meron|ba|pahingi|pakibigay|pakita|ng|dito|download|downloadable|of|for|do|you|have|documents?|dokumentong?|files?|forms?|templates?|pdfs?|papeles)\s*)+[?!.]*$/i.test(q.trim());
  if (!selected.length && !generic) return null;
  const items = selected.length ? selected : entries;
  return { answer: items.length ? choose(lang, selected.length ? "Here are the matching documents available in the Graduate School knowledge base. Select a file below to download it. Confirm that the issuing office and version apply to your program." : "These are the downloadable documents currently available in the Graduate School knowledge base. Select the form you need below. Confirm the appropriate version with your program or Registrar.", selected.length ? "Narito ang mga dokumentong tumutugma sa iyong hinahanap. Piliin ang file sa ibaba para ma-download ito. Kumpirmahin kung ang opisina at bersiyon ng form ay naaangkop sa inyong programa." : "Narito ang mga dokumentong kasalukuyang maaaring i-download mula sa Graduate School. Piliin ang form na kailangan mo. Kumpirmahin ang tamang bersiyon sa inyong programa o Registrar.") : choose(lang,"No downloadable documents have been uploaded yet.","Wala pang naka-upload na dokumentong maaaring i-download."), sources:items.map(e=>e.doc.title), documents:items.map(e=>e.link), hit:!!items.length, mode:"official" as const };
}
