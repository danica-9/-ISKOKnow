import type { Turn } from "./llm";

/** Conservative routing: don't let general AI invent institution-specific information. */
const SCHOOL = /\b(pup|gscpe|gsc?pe|graduate school|polytechnic university|ms\s*cpe|phd|doctorate|master'?s program|master'?s degree|master degree|master of science in computer engineering|masteral|mscpe|mba|dba|dpa|dem|msit|msce|msie|program chair|graduate programs?|masters programs?|master's programs?|degree programs?|gsee results?|application status|epermit|exam results?|how (?:do|can) (?:i|we) apply|how to apply|application process|(?:what|which) (?:graduate |degree )?programs (?:are )?(?:available|offered)|registrar|gsee|gsr|tuition|enroll(?:ment|ing)?|admission|readmission|scholarship|preregistration|pre-registration|leave of absence|loa|comprehensive exam(?:ination)?|student id|document downloads?|download(?:able)? (?:the )?(?:forms?|documents?|files?)|dokumentong?|pahingi|papeles|transcript of records|campus|cafeteria|miscellaneous fees|adviser fee|graduation|curriculum|overload|dropping|adding (?:a )?subject|thesis endorsement|dissertation manual|thesis manual|school policies|dress code|entrance exam|online application|application period|incomplete grade|lost id card|school records|shift (?:to|ng) (?:another )?program|editing endorsement|statistical (?:help|services)|thesis defense|final thesis|tesis|depensa|magpapalit ng pangalan|mag-add|mag-shift|drop a subject|return to school|how many (?:credit )?units|ilang (?:units|yunit)|what (?:subjects|courses) (?:do|should|will) (?:i|we) take)\b/i;
const SCHOOL_SHORT = /^(?:contact|fees?|requirements?|documents?|forms?|policies|programs?|schedule|deadline|magkano|bayad|papeles|kailangan|enrol|magenroll|mag-enroll|magapply|mag-apply|compre|tor|gwa|tesis|thesis|dissertation|defense|binding|adviser|specializations?|curriculum|subjects|courses|units|how much(?: is it)?|masteral|masters?|ms cpe)\s*[?!.]*$/i;
const TAGALOG_SCHOOL = /\b(mag-?enroll|mag-?apply|mag-?drop|mag-?dagdag|pagbalik|pagtatapos|makapag-?apply|mga programa|anong programa|makakuha ng (?:form|document)|pahingi|pakibigay|kolehiyo|unibersidad|kurikulum|tagapayo|bayad sa (?:school|paaralan)|gs registrar)\b/i;
const FOLLOW = /^(?:and\b|then\b|so\b|how about\b|what about\b|what is (?:his|her|their)\b|how (?:much|long|many) (?:is it|can it|does it|do i need|for)\b|(?:paano|ano|magkano) naman\b|e(?:h| di)?\s+yung\b|yung\b|yun\b|ito\b|iyan\b|that\b|it\b|for\b|explain (?:it|that|more)\b|tell me more\b|can you explain (?:it|that)\b)/i;
const GENERIC_KNOWLEDGE = /^(?:what (?:is|are|does)|define|explain|ano ang|ano (?:ibig sabihin|meaning) ng)\s+(?:an?\s+|the\s+)?(?:thesis|dissertation|curriculum|scholarship|admission|enrollment|tuition)(?:\s*\?|\s+mean\s*\?|\s*\.?$)/i;
export function refersToSchool(q: string): boolean {
  if (/\b(?:pup|gscpe|graduate school|polytechnic university|program chair|registrar|campus)\b/i.test(q)) return true;
  if (GENERIC_KNOWLEDGE.test(q.trim()) || /\b(?:in general|generally speaking|general definition)\b/i.test(q)) return false;
  return SCHOOL.test(q) || SCHOOL_SHORT.test(q.trim()) || TAGALOG_SCHOOL.test(q) ||
    /\b(?:form|section)\s*(?:no\.?\s*)?\d+\b/i.test(q) ||
    /\b(?:thesis|dissertation|defense|binding|adviser|manuscript|units|form|requirements?)\b.*\b(?:copies|margin|font|format|pages|fee|submit|deadline|how many|required|program|school)\b/i.test(q) ||
    /\b(?:copies|margin|font|format|pages|fee|submit|deadline|how many|required|program|school)\b.*\b(?:thesis|dissertation|defense|binding|adviser|manuscript|units|form|requirements?)\b/i.test(q);
}
export function scope(q: string, history: Turn[]): "official" | "general" {
  if (refersToSchool(q)) return "official";
  if (FOLLOW.test(q.trim())) {
    const last = [...history].reverse().find((t) => t.role === "user");
    if (last && refersToSchool(last.content)) return "official";
  }
  return "general";
}

/** A small, exact, offline arithmetic fast path. No eval, no generated code execution. */
export function arithmetic(q: string): string | null {
  const m = q.trim().match(/^(?:(?:what is|calculate|solve|compute|what'?s)\s+)?(-?\d{1,9}(?:\.\d{1,6})?)\s*([+\-*/×÷])\s*(-?\d{1,9}(?:\.\d{1,6})?)\s*[?=]?$/i);
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[3]), op = m[2];
  if ((op === "/" || op === "÷") && b === 0) return "Division by zero is undefined.";
  if (!m[1].includes(".") && !m[3].includes(".") && !["/", "÷"].includes(op)) {
    const x = BigInt(m[1]), y = BigInt(m[3]);
    const result = op === "+" ? x + y : op === "-" ? x - y : x * y;
    return `${m[1]} ${op} ${m[3]} = ${result}`;
  }
  const n = op === "+" ? a + b : op === "-" ? a - b : op === "*" || op === "×" ? a * b : a / b;
  const rounded = Number(n.toPrecision(12));
  return Number.isFinite(n) ? `${m[1]} ${op} ${m[3]} ${rounded === n ? "=" : "≈"} ${rounded}` : null;
}
