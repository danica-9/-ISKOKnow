import type { Branding } from "./types";

/** "IskoKnow" -> ["Isko", "Know"]; a name without a capital in the middle stays one colour. */
export function splitName(name: string): [string, string] {
  const m = name.match(/^(.+?)([A-Z][^A-Z]*)$/);
  return m && m[1].length > 1 ? [m[1], m[2]] : [name, ""];
}
/** Name used in "Ask ___": the override, or the first half of the system name ("IskoKnow" -> "Isko"). */
export const assistantLabel = (b: Branding) => b.assistantName || splitName(b.systemName)[0];
