import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { assistantLabel, splitName } from "./names";
import type { Branding, Doc, Enrollment, FooterLink, PublicDoc, Site } from "./types";

/**
 * Data layer. Today it reads/writes flat files under apps/web/content (same
 * records the original prototype used). Every function here maps 1:1 to a table in
 * supabase/migrations, so swapping to Supabase only touches this file.
 */
const ROOT = path.join(process.cwd(), "content");
const KB = path.join(ROOT, "knowledge");
export const FILES_DIR = path.join(process.cwd(), "public", "files");
const DATA = path.join(ROOT, "data");
const LOGS = path.join(ROOT, "logs");
/** Logos uploaded from the admin page. Served through /api/media so they work in production too. */
export const MEDIA_DIR = path.join(ROOT, "uploads");

let version = Date.now();
export const getVersion = () => version;
export const bump = () => (version = Math.max(Date.now(), version + 1));

export const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "doc";

function parse(id: string, raw: string): Doc {
  const meta: Record<string, string> = {};
  let body = raw;
  const m = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
  if (m) {
    for (const l of m[1].split("\n")) {
      const i = l.indexOf(":");
      if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim();
    }
    body = m[2];
  }
  return {
    id,
    title: meta.title || id,
    category: meta.category || "guideline",
    description: meta.description || "",
    file: meta.file || "",
    summary: meta.summary || "",
    text: body.trim(),
  };
}

const one = (s: string) => s.replace(/\s+/g, " ").trim();

export async function listDocs(): Promise<Doc[]> {
  const names = (await fs.readdir(KB).catch(() => [])).filter((n) => n.endsWith(".md")).sort();
  return Promise.all(names.map(async (n) => parse(n.slice(0, -3), await fs.readFile(path.join(KB, n), "utf8"))));
}

export const readable = (t: string) =>
  t.split("\n").filter((l) => !/^\s*SAMPLE TEMPLATE/i.test(l)).join("\n").trim();

export async function listPublicDocs(): Promise<PublicDoc[]> {
  return (await listDocs()).map((d) => ({ ...d, file: d.file ? "/files/" + d.file : null, text: readable(d.text).slice(0, 6000) }));
}

export async function saveDoc(d: Partial<Doc> & { title: string; text: string }): Promise<Doc> {
  const id = d.id || slug(d.title);
  const rec: Doc = {
    id, title: one(d.title).slice(0, 200), category: d.category || "guideline",
    description: one(d.description || ""), file: d.file || "", summary: one(d.summary || ""), text: d.text.trim(),
  };
  const fm = `---\ntitle: ${rec.title}\ncategory: ${rec.category}\ndescription: ${rec.description}\nfile: ${rec.file}\nsummary: ${rec.summary}\n---\n`;
  await fs.mkdir(KB, { recursive: true });
  await fs.writeFile(path.join(KB, id + ".md"), fm + rec.text + "\n", "utf8");
  bump();
  return rec;
}

export async function deleteDoc(id: string) {
  if (!/^[a-z0-9-]+$/.test(id)) return;
  await fs.rm(path.join(KB, id + ".md"), { force: true });
  bump();
}

export const DEFAULT_BRANDING: Branding = {
  systemName: "KnowHub", // fallback only; the real name is set in the admin page (branding.systemName)
  assistantName: "",
  tagline: "AI-Based GSCpE Knowledge Management System",
  organization: "Polytechnic University of the Philippines",
  unitName: "GSCpE",
  copyright: "© 2026 GSCpE, POLYTECHNIC UNIVERSITY OF THE PHILIPPINES GRADUATE SCHOOL",
  schoolYear: "SY 2026 – 2027",
  logos: [
    { src: "/logos/pup-seal.png", alt: "PUP seal" },
    { src: "/logos/gscpe-seal.png", alt: "Graduate School Computer Engineering seal" },
    { src: "/logos/pup-gs-seal.png", alt: "PUP Graduate School seal" },
  ],
  assistantLogo: "/logos/gscpe-seal.png",
  heroPrograms: [
    { pre: "Doctor of Philosophy in", main: "Computer Engineering", short: "(PhD CpE)" },
    { pre: "Master of Science in", main: "Computer Engineering", short: "(MS CpE)" },
  ],
  askChips: ["Admission requirements", "MS CpE curriculum", "PhD CpE", "Tuition", "Enrollment steps", "Contact"],
  programsIntro: "Computer Engineering at the PUP Graduate School, Sta. Mesa, Manila.",
};
export const DEFAULT_SERVICES: FooterLink[] = [
  { label: "PUP GSEE iApply", url: "https://www.pup.edu.ph/iapply/GSEE" },
  { label: "PUP Graduate School", url: "https://www.pup.edu.ph/gs/" },
  { label: "Graduate School Fees Schedule", url: "https://www.pup.edu.ph/gs/Fees" },
  { label: "MSE Program Units", url: "https://www.pup.edu.ph/gs/mse" },
];

const EMPTY_SITE: Site = {
  contacts: { chair: "", emails: [], phone: "", facebook: "" }, programs: [],
  branding: DEFAULT_BRANDING, footer: { servicesTitle: "ONLINE SERVICES", services: DEFAULT_SERVICES },
};
const EMPTY_ENROLL: Enrollment = { intro: "", link: { label: "", url: "" }, steps: [], sections: [] };

const str = (v: unknown, d: string, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : d);
const strs = (v: unknown, d: string[]) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean).slice(0, 30) : d);
/** Only http(s), mailto and same-site paths are allowed in links, so a pasted "javascript:" link can't be saved. */
export const safeUrl = (v: unknown) => { const u = typeof v === "string" ? v.trim() : ""; return /^(https?:\/\/|mailto:|\/(?!\/))/i.test(u) ? u.slice(0, 500) : ""; };
/** Images must be the built-in /logos files, an upload from /api/media, or an https link. */
export const safeImg = (v: unknown) => { const u = typeof v === "string" ? v.trim() : ""; return /^(\/logos\/|\/api\/media\/|https:\/\/)/i.test(u) ? u.slice(0, 500) : ""; };

/** Fills anything missing with defaults and cleans what the admin saved. Used on read and on save. */
export function normalizeSite(raw: unknown): Site {
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<Site>;
  const b = (s.branding && typeof s.branding === "object" ? s.branding : {}) as Partial<Branding>;
  const D = DEFAULT_BRANDING;
  const logos = Array.isArray(b.logos)
    ? b.logos.map((l) => ({ src: safeImg(l?.src), alt: str(l?.alt, "Logo", 120) || "Logo" })).filter((l) => l.src).slice(0, 6)
    : D.logos;
  const heroPrograms = Array.isArray(b.heroPrograms)
    ? b.heroPrograms.map((p) => ({ pre: str(p?.pre, "", 80), main: str(p?.main, "", 80), short: str(p?.short, "", 40) })).filter((p) => p.pre || p.main || p.short).slice(0, 4)
    : D.heroPrograms;
  const f = (s.footer && typeof s.footer === "object" ? s.footer : {}) as Partial<Site["footer"]>;
  const services = Array.isArray(f.services)
    ? f.services.map((x) => ({ label: str(x?.label, "", 100), url: safeUrl(x?.url) })).filter((x) => x.label && x.url).slice(0, 12)
    : DEFAULT_SERVICES;
  return {
    contacts: { ...EMPTY_SITE.contacts, ...(s.contacts || {}) },
    programs: Array.isArray(s.programs) ? s.programs : [],
    branding: {
      systemName: str(b.systemName, D.systemName, 40) || D.systemName,
      assistantName: str(b.assistantName, D.assistantName, 30),
      tagline: str(b.tagline, D.tagline, 120),
      organization: str(b.organization, D.organization, 120),
      unitName: str(b.unitName, D.unitName, 60),
      copyright: str(b.copyright, D.copyright, 200),
      schoolYear: str(b.schoolYear, D.schoolYear, 40),
      logos,
      assistantLogo: "assistantLogo" in b ? safeImg(b.assistantLogo) : D.assistantLogo,
      heroPrograms,
      askChips: strs(b.askChips, D.askChips),
      programsIntro: str(b.programsIntro, D.programsIntro, 240),
    },
    footer: { servicesTitle: str(f.servicesTitle, "ONLINE SERVICES", 40), services },
  };
}

export async function getSite(): Promise<Site> {
  try { return normalizeSite(JSON.parse(await fs.readFile(path.join(DATA, "site.json"), "utf8"))); } catch { return normalizeSite(EMPTY_SITE); }
}
export async function getEnrollment(): Promise<Enrollment> {
  try { return { ...EMPTY_ENROLL, ...JSON.parse(await fs.readFile(path.join(DATA, "enrollment.json"), "utf8")) }; } catch { return EMPTY_ENROLL; }
}
export async function saveJson(name: "site" | "enrollment", value: unknown) {
  await fs.mkdir(DATA, { recursive: true });
  await fs.writeFile(path.join(DATA, name + ".json"), JSON.stringify(value, null, 2), "utf8");
  bump();
}

export async function logQuestion(q: string, hit: boolean) {
  await fs.mkdir(LOGS, { recursive: true });
  await fs.appendFile(path.join(LOGS, "questions.jsonl"), JSON.stringify({ t: Math.floor(Date.now() / 1000), q, hit }) + "\n", "utf8");
}
export async function readQuestions(limit = 50): Promise<{ t: number; q: string; hit: boolean }[]> {
  try {
    const lines = (await fs.readFile(path.join(LOGS, "questions.jsonl"), "utf8")).trim().split("\n").filter(Boolean);
    return lines.slice(-limit).reverse().map((l) => JSON.parse(l));
  } catch { return []; }
}

export { assistantLabel, splitName };
