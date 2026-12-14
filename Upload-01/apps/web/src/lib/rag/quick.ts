import { getEnrollment, getSite, getVersion, listDocs } from "../repo";
import { choose, filipinoFee, language } from "./language";
import { enrollmentFil } from "./enrollment-fil";
import { GS, GSEE, PROCEDURE, REQUIREMENTS } from "./official-links";
import type { Turn } from "./llm";

type DirectAnswer = { answer: string; sources: string[]; hit: boolean; mode: "official" };
type Level = "ms" | "phd";
type FeeKind = "tuition" | "entrance" | "misc" | "adviser" | "lab";
type Fee = { kind: FeeKind; level?: Level; value: number; source: string; text: string };
const master = /\b(?:master'?s?|masteral|mscpe|ms\s*cpe|mse|masterado)\b/i;
const doctorate = /\b(?:ph\.?d\.?|doctorate|doctoral|doctor of philosophy)\b/i;
const asksBoth = (q: string) => master.test(q) && doctorate.test(q) || /\b(?:both|all programs|all degrees|compare|comparison)\b/i.test(q);
const levelOf = (q: string): Level | undefined => doctorate.test(q) && !master.test(q) ? "phd" : master.test(q) && !doctorate.test(q) ? "ms" : undefined;
const priceWords = /\b(?:how much|magkano|cost|price|tuition|fees?|bayad|presyo|per unit|babayaran|payment|charge)\b/i;
const otherCost = /\b(?:parking|cafeteria|dormitory|dorm|housing|scholarship|refund|discount|graduation|replacement|id card|transcript|penalty)\b/i;
function feeIntent(q: string): FeeKind | null {
  if (!priceWords.test(q) || otherCost.test(q) || /\b(?:how much time|how much longer|how much effort|how much work|how much credit)\b/i.test(q)) return null;
  if (/\b(?:entrance exam|gsee|admission exam|application fee)\b/i.test(q)) return "entrance";
  if (/\b(?:miscellaneous|misc)\b/i.test(q)) return "misc";
  if (/\b(?:advis(?:er|or)|supervisor)\b/i.test(q)) return "adviser";
  if (/\b(?:lab(?:oratory)? fees?)\b/i.test(q)) return "lab";
  if (/\b(?:tuition|per unit)\b/i.test(q) || levelOf(q) || /\b(?:master|doctorate|degree|graduate school|gscpe|ms cpe|phd|program)\b/i.test(q) && /\b(?:how much|magkano|cost|price|fee|bayad)\b/i.test(q) || /^(?:tuition(?: fees?)?|fees?|magkano(?: ang)?(?: tuition| bayad)?|bayad|how much(?: is(?: the)? tuition(?: fee)?)?)[?!.]*$/i.test(q.trim())) return "tuition";
  return null;
}
const follow = /^(?:and|how about|what about|for|(?:paano|ano|magkano) naman|e(?:h| di)? yung|yung|how much(?: is it)?|magkano)\b/i;
export function contextualFee(q: string, history: Turn[]): { kind: FeeKind; level?: Level; total: boolean } | null {
  const previous = [...history].reverse().find((t) => t.role === "user")?.content || "";
  const direct = feeIntent(q);
  const continuation = follow.test(q.trim());
  const inherited = continuation ? feeIntent(previous) : null;
  // Only inherit price intent for genuine short degree/price follow-ups, not a new subject.
  const newTopic = /\b(?:requirements?|curriculum|subjects|specializations?|contact|email|schedule|deadline|enrollment steps|admission process|documents?|forms?)\b/i.test(q);
  const shortFeeFollow = continuation && !newTopic && !otherCost.test(q) && (master.test(q) || doctorate.test(q) || /^(?:how much(?: is it)?|magkano(?: naman)?|what about it|and the fees?)[?!.]*$/i.test(q.trim()));
  const kind = direct || (shortFeeFollow ? inherited || (/^(?:how much|magkano)\b/i.test(q.trim()) && levelOf(previous) ? "tuition" : null) : null);
  if (!kind) return null;
  const explicit = levelOf(q);
  const level = asksBoth(q) ? undefined : explicit || (continuation && !master.test(q) && !doctorate.test(q) ? levelOf(previous) : undefined) || (kind === "tuition" ? "ms" : undefined);
  const total = kind === "tuition" && !/\bper unit\b/i.test(q) && /\b(?:total|entire|whole|full|degree|program|master'?s?|masteral|doctorate|phd)\b/i.test(q);
  return { kind, level, total };
}

const money = (n: number) => "PhP " + n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const degreeName = (l: Level) => l === "ms" ? "Master's (MS CpE)" : "Doctorate (PhD CpE)";
const feeName = (f: FeeKind) => ({ tuition: "Tuition", entrance: "Entrance exam fee", misc: "Miscellaneous fees", adviser: "Adviser fee", lab: "Laboratory fees" })[f];
const result = (answer: string, sources: string[], hit = true): DirectAnswer => ({ answer, sources: [...new Set(sources)], hit, mode: "official" });

let cached: { version: number; fees: Fee[]; units: Record<string, number> } | undefined;
async function feeRecords() {
  const version = getVersion();
  if (cached?.version === version) return cached;
  const [enrollment, docs, site] = await Promise.all([getEnrollment(), listDocs(), getSite()]);
  const fees: Fee[] = [];
  const read = (text: string, source: string, implied?: Level) => {
    for (const sentence of text.split(/\n|(?<=\.)\s+/)) {
      const m = sentence.match(/(?:PhP\s*|₱\s*|PHP\s*)([\d,]+(?:\.\d{1,2})?)/i);
      if (!m) continue;
      const value = Number(m[1].replace(/,/g, ""));
      if (!Number.isFinite(value) || value < 0) continue;
      // A sentence can contain both tuition and an adviser charge; parse each named amount separately.
      const patterns: [FeeKind, RegExp][] = [
        ["tuition", /\btuition\b[^.;\n]{0,90}?(?:php|₱)\s*([\d,]+(?:\.\d{1,2})?)/i],
        ["entrance", /\b(?:entrance exam fee|gsee fee|admission exam fee)\b[^.;\n]{0,90}?(?:php|₱)\s*([\d,]+(?:\.\d{1,2})?)/i],
        ["misc", /\bmiscellaneous fees?\b[^.;\n]{0,90}?(?:php|₱)\s*([\d,]+(?:\.\d{1,2})?)/i],
        ["adviser", /\badvis(?:er|or) fees?\b[^.;\n]{0,90}?(?:php|₱)\s*([\d,]+(?:\.\d{1,2})?)/i],
        ["lab", /\blaboratory fees?\b[^.;\n]{0,90}?(?:php|₱)\s*([\d,]+(?:\.\d{1,2})?)/i],
      ];
      for (const [kind, re] of patterns) {
        const match = sentence.match(re);
        if (!match) continue;
        const amount = Number(match[1].replace(/,/g, ""));
        const level = kind === "tuition" || kind === "adviser" ? levelOf(sentence) || implied : undefined;
        if (kind === "tuition" && (!level || !/\bper unit\b/i.test(sentence))) continue;
        if (Number.isFinite(amount) && !fees.some(f => f.kind === kind && f.level === level && f.value === amount && f.source === source)) fees.push({ kind, level, value: amount, source, text: sentence });
      }
    }
  };
  for (const s of enrollment.sections) for (const item of s.items) read(item, "Enrollment Guide › " + s.title);
  for (const step of enrollment.steps) read(step.title + ": " + step.text, "Enrollment Guide › " + step.title);
  for (const doc of docs.filter(d => /tuition|schedule of fees/i.test(d.title))) read(doc.text, doc.title);
  const units: Record<string, number> = {};
  for (const p of site.programs) {
    const level = levelOf(p.name) || levelOf(p.short);
    if (!level) continue;
    read(p.intro, p.short + " Program", level);
    if (p.groups.length) units[level] = p.groups.reduce((n, g) => n + (+g.units || 0), 0);
  }
  const value = { version, fees, units };
  if (getVersion() === version) cached = value;
  return value;
}

/** Intent-aware fee answers are derived from current admin content, never generated from model memory. */
export async function quickTuition(q: string, history: Turn[] = []): Promise<DirectAnswer | null> {
  const intent = contextualFee(q, history);
  if (!intent) return null;
  const { kind, level, total } = intent;
  const { fees, units } = await feeRecords();
  if (kind !== "tuition") {
    const found = fees.filter(f => f.kind === kind && (!level || !f.level || f.level === level));
    if (!found.length) return result(`I don't have a confirmed ${feeName(kind).toLowerCase()} amount in the stored school records. Please confirm it with the Program Chair or Registrar.`, [], false);
    const values = [...new Set(found.map(f => f.value))];
    const lines = values.map(v => `${money(v)} — ${found.filter(f => f.value === v).map(f => f.level ? degreeName(f.level) : f.source).filter((x,i,a) => a.indexOf(x) === i).join(", ")}`);
    return result(`${feeName(kind)} listed in the school's records:\n${lines.join("\n")}${values.length > 1 ? "\nThe records disagree; confirm before paying." : ""}\nRates may change; confirm with the Registrar.`, found.map(f => f.source));
  }
  const lines: string[] = [], sources: string[] = [];
  for (const l of level ? [level] : ["ms", "phd"] as Level[]) {
    const found = fees.filter(f => f.kind === "tuition" && f.level === l);
    const rates = [...new Set(found.map(f => f.value))];
    if (!rates.length) { lines.push(`${degreeName(l)}: no confirmed per-unit tuition recorded.`); continue; }
    sources.push(...found.map(f => f.source));
    if (rates.length > 1) {
      lines.push(`${degreeName(l)} — the stored sources list different ${l === "phd" ? "doctorate" : "master’s"} tuition rates:
` + rates.map(v => `• ${money(v)} per unit (${found.filter(f => f.value === v).map(f => f.source).join("; ")})`).join("\n") + "\nPlease confirm the correct amount before paying.");
    } else {
      lines.push(`${degreeName(l)} tuition: ${money(rates[0])} per unit.`);
      if (total && units[l] > 0) {
        lines.push(`Estimated tuition only for the ${units[l]} listed curriculum units: ${units[l]} × ${money(rates[0])} = ${money(units[l] * rates[0])}. This is not an official total bill.`);
        sources.push(l === "ms" ? "MS CpE Program › curriculum" : "PhD CpE Program › curriculum");
      } else if (total) lines.push("The total program cost cannot be calculated from the available curriculum information.");
    }
  }
  const misc = [...new Set(fees.filter(f => f.kind === "misc").map(f => f.value))];
  if (misc.length === 1) { lines.push(`Listed miscellaneous fees: ${money(misc[0])} (the guide does not specify how often this is charged).`); sources.push(...fees.filter(f => f.kind === "misc").map(f => f.source)); }
  if (!sources.length) return result("The stored records do not specify a confirmed tuition amount. Please contact the Registrar.", [], false);
  lines.push("Other fees, extra units and rate changes may affect the final cost. Confirm the current assessment with the Registrar or Program Chair.");
  return result(lines.join("\n\n"), sources);
}

/** Direct structured answers for common student queries, without an LLM or unrelated document snippets. */
export async function quickSchool(q: string, history: Turn[] = []): Promise<DirectAnswer | null> {
  const otherProgram = /\b(?:mba|dba|dpa|dem|msit|msce|msie|ma psychology|psychology|economics|education management|business administration|civil engineering|industrial engineering|electronics engineering|information technology|tourism|public administration|applied statistics|english language studies|philippine studies|philosophy in filipino)\b/i.test(q) && !/\b(?:computer engineering|cpe|gscpe)\b/i.test(q);
  if (otherProgram) return result(choose(language(q), "The detailed uploaded program records cover Computer Engineering. I cannot confirm the requirements, fees or curriculum for that other program from those records. Check the official PUP Graduate School program list and admissions page: " + GS + "\n" + REQUIREMENTS, "Computer Engineering ang sakop ng detalyadong naka-upload na talaan. Hindi ko makukumpirma mula rito ang requirements, matrikula o kurikulum ng ibang programang iyon. Tingnan ang opisyal na listahan at admission information ng PUP: " + GS + "\n" + REQUIREMENTS), ["PUP Graduate School official website"], false);
  const fee = await quickTuition(q, history);
  const lang = language(q);
  const t = (en: string, fil: string) => choose(lang, en, fil);
  const tr = (value: string) => lang === "fil" ? enrollmentFil[value] || value : value;
  if (fee) return { ...fee, answer: lang === "fil" ? filipinoFee(fee.answer) : fee.answer };
  const [site, enrollment] = await Promise.all([getSite(), getEnrollment()]);
  const level = asksBoth(q) ? undefined : levelOf(q) || "ms";
  if (/\b(?:what is|ano ang|about) (?:the )?pup graduate school\b/i.test(q)) return result(t("The PUP Graduate School provides advanced professional studies and research leading to master’s and doctorate degrees. See the official program list at " + GS + ". For admission, use " + GSEE, "Nagbibigay ang PUP Graduate School ng advanced professional studies at pananaliksik para sa master’s at doctorate degrees. Tingnan ang opisyal na listahan ng mga programa sa " + GS + ". Para sa admission, gamitin ang " + GSEE), ["PUP Graduate School official website"]);
  if (/\b(?:what|which) (?:graduate |degree )?programs (?:are )?(?:available|offered)\b/i.test(q) || /\b(?:ano(?:-ano)?|anong) (?:ang )?(?:mga )?(?:programa|programs?|kurso)\b/i.test(q) || /^(?:what (?:are|is) the |what |which |list |show me |available |ano(?:-ano)? ang |anong )?(?:pup )?(?:graduate school |graduate |degree )?(?:programs?|degrees?|courses? offered|available programs?)(?: (?:at|in|ng|sa) (?:pup|graduate school|pup graduate school))?[?!.]*$/i.test(q.trim())) {
    return result(t("PUP Graduate School offers master's and doctorate programs. This portal has detailed records for MS CpE and PhD CpE. For the complete official program list and application information, see " + GS + "\n" + GSEE, "May mga master's at doctorate program ang PUP Graduate School. Kasalukuyang nakatuon sa MS CpE at PhD CpE ang detalyadong talaan ng portal. Para sa kumpletong listahan at impormasyon sa pag-aapply, tingnan ang " + GS + "\n" + GSEE), ["PUP Graduate School official website"]);
  }
  if (/\b(?:gsee|entrance exam|admission|application)\b/i.test(q) && /\b(?:download|form|payment voucher|application link|pahingi|pakibigay)\b/i.test(q) && !/\b(?:requirements?|prerequisites?|documents? needed)\b/i.test(q)) return result(t("Use PUP iApply to access your official application form or payment voucher. These are generated for your own application; the assistant cannot generate them. Follow the official procedure: " + PROCEDURE + "\n" + GSEE, "Gamitin ang PUP iApply para ma-access ang opisyal na application form o payment voucher. Nakabatay ang mga ito sa iyong sariling application; hindi ito magagawa ng assistant. Sundin ang opisyal na gabay: " + PROCEDURE + "\n" + GSEE), ["PUP iApply official procedure"]);
  if (/\b(?:application status|check (?:my )?(?:exam )?results?|epermit|exam result|status ng application|resulta ng (?:exam|pagsusulit))\b/i.test(q)) return result(t("Check your personal application status, ePermit or examination results through PUP iApply. ISKOKnow cannot access your personal account. Official application instructions: " + PROCEDURE + "\n" + GSEE, "Tingnan ang status ng application, ePermit o resulta ng pagsusulit sa PUP iApply. Walang access ang ISKOKnow sa iyong personal na account. Opisyal na gabay: " + PROCEDURE + "\n" + GSEE), ["PUP iApply official procedure"]);
  const scheduleNote = t("\nConfirm the current application period and instructions on PUP iApply: " + GSEE, "\nKumpirmahin ang kasalukuyang application period at mga tagubilin sa PUP iApply: " + GSEE);
  const program = level ? site.programs.find(p => level === levelOf(p.name)) : undefined;
  const sections = (rx: RegExp) => enrollment.sections.filter(s => rx.test(s.title) && (!level || !levelOf(s.title) || levelOf(s.title) === level));
  const format = (ss: typeof enrollment.sections) => result(ss.map(s => tr(s.title) + ":\n" + s.items.map(x => "• " + tr(x)).join("\n") + (s.note ? "\n" + tr(s.note) : "")).join("\n\n"), ss.map(s => "Enrollment Guide › " + s.title));
  if (/\b(?:requirements?|prerequisites?|eligib(?:le|ility)|papeles|kailangan(?:g)?|documents?|dokumentong?)\b/i.test(q) && (/\b(?:apply|applicants?|admission|enroll(?:ment)?|master'?s?|masteral|phd|doctorate|mag-?apply|mag-?enroll|makapag-?apply|graduate school)\b/i.test(q) || /^(?:requirements?|papeles)[?!.]*$/i.test(q.trim())) && !/\b(?:thesis|dissertation|graduation|leave|shift|overload|specific form)\b/i.test(q)) {
    const ss = sections(/\b(?:requirements|prerequisites)\b/i);
    const selected = /\benrollment documents\b/i.test(q) ? sections(/enrollment documents/i) : ss;
    if (selected.length) { const a = format(selected); return {...a, answer: a.answer + scheduleNote}; }
  }
  if (/\b(?:how (?:do|can) (?:i|we) (?:apply|enroll)|how to (?:apply|enroll)|enrollment steps|application process|paano (?:po )?(?:ako )?(?:mag-?|makapag-?)(?:enroll|apply)|proseso ng (?:pag-?apply|enrollment))\b/i.test(q) && !/\b(?:leave|absence|scholarship|financial aid|graduation|readmission|shift|transfer|overload|form|id card|discount|refund|comprehensive|thesis|dissertation)\b/i.test(q) && enrollment.steps.length) {
    return result(enrollment.steps.map((s,i) => `${i+1}. ${tr(s.title)}: ${tr(s.text)}`).join("\n") + (enrollment.link.url ? t("\nApply here: ", "\nMag-apply rito: ") + enrollment.link.url : "") + scheduleNote, ["Enrollment Guide › Steps"]);
  }
  if (/\b(?:application (?:period|schedule|deadline)|deadline (?:to apply|for application)|online application period|entrance exam schedule|kailan (?:ang )?(?:application|enrollment|entrance exam)|kelan (?:ang )?(?:application|enrollment|entrance exam))\b/i.test(q)) {
    const ss = sections(/schedule and venue/i);
    if (ss.length) { const a = format(ss); return {...a, answer:a.answer + scheduleNote}; }
  }
  if (/\b(?:registrar|graduate school office)\b/i.test(q) && /\b(?:contact|phone|number|email|saan|tawag|numero|opisina|hours)\b/i.test(q)) {
    const ss = sections(/inquiries|schedule and venue/i);
    if (ss.length) return format(ss);
  }
  if (/^(?:contact|email|phone|program chair)[?!.]*$/i.test(q.trim()) || /\b(?:program chair|chairperson)\b/i.test(q) && /\b(?:who|sino|contact|email|phone|number)\b/i.test(q)) {
    const c = site.contacts;
    return result([c.chair && t("Program Chair: ", "Tagapangulo ng Programa: ") + c.chair, c.emails.length && "Email: " + c.emails.join(", "), c.phone && t("Phone: ", "Numero ng telepono: ") + c.phone].filter(Boolean).join("\n"), ["Program Contacts"]);
  }
  if (program && /^(?:what is|tell me about|explain|describe)\s+(?:the\s+)?(?:ms\s*cpe|mscpe|master'?s? degree(?: in computer engineering)?|master of science in computer engineering|phd\s*cpe|doctorate)(?:\s+(?:in|at)\s+pup)?[?!.]*$/i.test(q.trim()) && program.intro) return result(program.name + ": " + tr(program.intro), [program.short + " Program"]);
  if (program && /\b(?:specializations?|majors?|specialties)\b/i.test(q) && program.specializations.length) return result(program.name + t(" specializations:\n", " — mga espesyalisasyon:\n") + program.specializations.map(s => "• " + s).join("\n"), [program.short + " Program"]);
  if (program && /\b(?:thesis|dissertation)\b/i.test(q) && /\b(?:how many units|ilang units|ilang yunit|number of units|credit units)\b/i.test(q)) {
    const g = program.groups.find(g => /thesis|dissertation/i.test(g.name));
    if (g) return result(`${program.short} ${g.name}: ${g.units} ${t("units","unit")}.`, [program.short + " Program › curriculum"]);
  }
  if (program && /\b(?:how many|ilang|total|number of)\s+(?:credit\s+)?(?:units|yunit)\b/i.test(q) && !/\b(?:thesis|dissertation|per semester|pre-degree|overload|additional)\b/i.test(q) && program.groups.length) {
    return result(`${program.name}: ${program.groups.reduce((n,g) => n + (+g.units || 0), 0)} ${t("listed curriculum units","unit na nakalista sa kurikulum")}. ${program.groups.map(g => g.name + ": " + g.units).join("; ")}.`, [program.short + " Program › curriculum"]);
  }
  if (program && /\b(?:curriculum|subjects|courses|units)\b/i.test(q) && !/\b(?:thesis|dissertation|pre-degree|additional|overload|drop|add)\b/i.test(q) && program.groups.length) {
    const total = program.groups.reduce((n,g) => n + (+g.units || 0), 0);
    return result(`${program.name}: ${total} ${t("listed units","nakalistang unit")}.\n` + program.groups.map(g => `${g.name} (${g.units} units): ${g.subjects.join("; ")}`).join("\n"), [program.short + " Program"]);
  }
  return null;
}
