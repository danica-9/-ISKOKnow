export type Category = "form" | "procedure" | "guideline" | "policy" | "program";
export const CATEGORIES: Category[] = ["form", "procedure", "guideline", "policy", "program"];

export type Doc = {
  id: string;
  title: string;
  category: Category | string;
  description: string;
  file: string; // file name inside public/files, or ""
  summary: string;
  text: string;
};
export type PublicDoc = Omit<Doc, "file"> & { file: string | null };

export type Group = { name: string; units: number; subjects: string[] };
export type Program = { id: string; name: string; short: string; intro: string; specializations: string[]; groups: Group[] };
export type Logo = { src: string; alt: string };
export type HeroProgram = { pre: string; main: string; short: string };
export type Branding = {
  systemName: string;      // e.g. "IskoKnow" (a capital letter in the middle gives the two-colour look: Isko + Know)
  assistantName: string;   // blank = taken from the system name ("Isko" -> "Ask Isko")
  tagline: string;         // line under the big name on the home page
  organization: string;    // line above the logos on the home page
  unitName: string;        // short name of the office / program (used in the AI and footer)
  copyright: string;       // footer bottom line
  schoolYear: string;      // e.g. "SY 2026 – 2027" (blank hides it)
  logos: Logo[];           // home page logos (add / change / remove)
  assistantLogo: string;   // logo shown in the assistant chat ("" = none)
  heroPrograms: HeroProgram[];
  askChips: string[];      // suggestion buttons in the assistant chat
  programsIntro: string;   // sentence under the Programs heading
};
export type FooterLink = { label: string; url: string };
export type Site = {
  contacts: { chair: string; emails: string[]; phone: string; facebook: string };
  programs: Program[];
  branding: Branding;
  footer: { servicesTitle: string; services: FooterLink[] };
};
export type Enrollment = {
  intro: string;
  link: { label: string; url: string };
  steps: { title: string; text: string }[];
  sections: { title: string; items: string[]; note: string }[];
};
