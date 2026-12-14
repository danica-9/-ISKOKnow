/** Tokenisation, stop-words and an English <-> Filipino <-> Taglish term map (terms only, no facts). */
export const STOP = new Set(("the a an of to in on for and or is are was were what how do does did i my me can you your be at by with about it this that there any if " +
  "ang ng sa na ko ba ano paano ay mga po at para kung ito yung yun mo namin natin pwede pwedeng may meron ba sino saan kailan who where when which tell " +
  "mag nag pag ma naman lang din rin ba nga pa pala ako kami tayo niya nila siya ka ho opo please pls need want gusto ko nais would should could will " +
  "are am been has have had get got use used so than then them they their our we us as from into out up not no yes also just gaano anong bago ngayon").split(" "));

/** weight 0.5 in BM25 so a mapped term never outranks the term the person actually typed. */
export const SYN: Record<string, string> = {
  kailangang: "requirement", ipasa: "submit submission", isu: "submit", katagal: "long duration period", huling: "last deadline", araw: "date schedule", record: "record", ilang: "number",
  magkano: "tuition fee cost", bayad: "fee tuition payment", presyo: "tuition fee", cost: "tuition fee", price: "tuition fee", pay: "fee payment", tuition: "fee",
  kailangan: "requirement", requirements: "requirement", papeles: "document requirement", dokumento: "document", dokumentong: "document", requirement: "document",
  enroll: "enrollment", enrol: "enrollment", enrolment: "enrollment", magenroll: "enrollment enroll", mag: "", apply: "admission application", application: "admission application",
  magapply: "admission application", admission: "application requirement", loa: "leave absence", leave: "leave absence", umalis: "leave absence withdraw",
  grad: "graduation", graduate: "graduation", magtapos: "graduation", pagtatapos: "graduation", tesis: "thesis", dissertation: "thesis", advisor: "adviser", tagapayo: "adviser",
  doctorate: "phd doctor", doctoral: "phd doctor", masters: "master ms", masteral: "master ms", email: "email contact", tawag: "phone contact", number: "phone contact",
  contact: "contact email phone", gwa: "weighted average grade", grade: "grade", marka: "grade", chair: "chair contact", dean: "dean contact", head: "chair contact",
  kelan: "when schedule deadline", kailan: "when schedule deadline", deadline: "schedule date", iskedyul: "schedule", schedule: "schedule date", oras: "time schedule office hours",
  hakbang: "step procedure", proseso: "procedure process step", steps: "step procedure", procedure: "step process", paraan: "step procedure",
  drop: "dropping changing", magdrop: "dropping changing", mag_drop: "dropping changing", add: "adding subject", magdagdag: "adding subject", dagdag: "adding additional subject",
  palit: "change changing", baguhin: "change correction", ilipat: "shift transfer", lumipat: "shift transfer", shifting: "shift transfer program", balik: "readmission return",
  pagbalik: "readmission return", readmit: "readmission", readmission: "readmission return", transcript: "transcript credential", tor: "transcript credential record",
  kopya: "copy copies", copies: "copy", pabinding: "binding", binding: "binding hardbound", sipi: "defense", depensa: "defense", defense: "defense oral", defend: "defense oral",
  panel: "panel evaluator committee", pasulat: "writing manuscript", format: "format manuscript margin font", font: "font arial format", margin: "margin format",
  kopyrayt: "copyright", id: "id card identification", lost: "lost replacement", nawala: "lost replacement", sira: "damaged replacement", libre: "free", scholarship: "scholarship",
  pangalan: "name correction", kapanganakan: "birth date correction", birthday: "birth date", comprehensive: "comprehensive examination", compre: "comprehensive examination",
  exam: "examination exam", pagsusulit: "examination exam", gsee: "entrance examination exam", interview: "interview", panayam: "interview", sino: "who contact",
  opisina: "office registrar", registrar: "registrar office", cashier: "cashier payment", overload: "overload additional units", units: "unit", yunit: "unit",
  subject: "subject course", kurso: "course subject", asignatura: "subject course", program: "program", curriculum: "curriculum subjects units", kurikulum: "curriculum subjects units",
  specialization: "specialization major", pagdadalubhasa: "specialization major", incomplete: "incomplete completion grade", completion: "completion incomplete grade",
};

const stem = (w: string) => {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("es") && /(sh|ch|x|ss)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
};
/** Lower-case, strip accents, split on non-alphanumerics, light stemming. */
export const tok = (s: string): string[] =>
  (s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]+/g) || []).map(stem);

export type QTerm = { t: string; w: number };
/** Question terms: typed words weight 1, mapped words weight 0.5. */
export function queryTerms(q: string): QTerm[] {
  const m = new Map<string, number>();
  const put = (t: string, w: number) => { if (t && !STOP.has(t) && t.length > 1) m.set(t, Math.max(m.get(t) || 0, w)); };
  for (const raw of (q.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]+/g) || [])) {
    const t = stem(raw);
    if (STOP.has(t) || STOP.has(raw)) continue;
    put(t, 1);
    for (const x of tok(SYN[raw] ?? SYN[t] ?? "")) put(x, 0.5);
  }
  return [...m].map(([t, w]) => ({ t, w }));
}

const GREET = new Set("hello hi hey hola helo hallo kumusta kamusta musta good morning afternoon evening day greetings yo po there ai bot all everyone".split(" "));
const GREET_WORDS = new Set("hello hi hey hola helo hallo kumusta kamusta musta greetings yo".split(" "));
export const isGreeting = (q: string, extra: string[] = []) => {
  const t = tok(q);
  return t.length > 0 && t.every((w) => GREET.has(w) || extra.includes(w)) && (t.some((w) => GREET_WORDS.has(w)) || t[0] === "good");
};
const THANKS = new Set("thanks thank you salamat po ty tnx ok okay sige got it great nice".split(" "));
export const isThanks = (q: string) => { const t = tok(q); return t.length > 0 && t.length <= 5 && t.every((w) => THANKS.has(w)) && t.some((w) => ["thank", "thanks", "salamat", "ty", "tnx"].includes(w)); };
