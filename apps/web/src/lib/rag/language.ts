/** Locale is chosen from the current question, never from retrieved English text. */
export type Language = "en" | "fil";
export function language(q: string): Language {
  if (/\b(?:answer|reply|respond|explain|write)\s+(?:me\s+)?in\s+english\b/i.test(q)) return "en";
  if (/\b(?:in (?:tagalog|filipino)|sa (?:tagalog|filipino)|tagalugin)\b/i.test(q)) return "fil";
  return /\b(?:ano(?:ng)?|paano|papaano|magkano|saan|kailan|kelan|sino|ilang|bakit|kumusta|kamusta|musta|salamat|mag-?apply|mag-?enroll|mag-?drop|mag-?shift|makapag-?apply|makakuha|kailangan(?:g)?|papeles|dokumentong?|bayad|babayaran|puwede|pwede|pahingi|pakibigay|paki-?send|pakisend|pakita|hingi|nais|gusto|mayroon|meron|nawala|tesis|yung|iyong|naman|po|opo|ba|ko|ng|sa|ang|mga|ito|ako|ninyo|mo)\b/i.test(q) ? "fil" : "en";
}
export const choose = (l: Language, en: string, fil: string) => l === "fil" ? fil : en;
export const languageInstruction = (l: Language) => l === "fil" ? "Respond in natural Filipino (Tagalog), even if the sources are English. Keep official document titles, program names, acronyms, amounts and URLs unchanged. English technical terms are acceptable; use Filipino explanations." : "Respond entirely in English, keeping official titles, names, amounts and URLs unchanged.";

/** Translate answer scaffolding offline, preserving administrative records and values verbatim. */
export function filipinoFee(text: string): string {
  const replacements: [RegExp,string][] = [
    [/Master's \(MS CpE\) tuition:/g,"Matrikula para sa Master's (MS CpE):"], [/Doctorate \(PhD CpE\) tuition:/g,"Matrikula para sa Doctorate (PhD CpE):"],
    [/ per unit/g," bawat unit"], [/Estimated tuition only for the (\d+) listed curriculum units:/g,"Tinatayang matrikula lamang para sa $1 unit na nakalista sa kurikulum:"],
    [/This is not an official total bill\./g,"Hindi ito ang opisyal na kabuuang halaga ng babayaran."],
    [/Listed miscellaneous fees:/g,"Nakalistang miscellaneous fees:"], [/the guide does not specify how often this is charged/g,"hindi nakasaad sa gabay kung gaano kadalas ito sinisingil"],
    [/Other fees, extra units and rate changes may affect the final cost\. Confirm the current assessment with the Registrar or Program Chair\./g,"Maaaring magbago ang kabuuang halaga dahil sa ibang bayarin, dagdag na units, o bagong rates. Kumpirmahin ang kasalukuyang assessment sa Registrar o Program Chair."],
    [/the stored sources list different (?:doctorate|master’s) tuition rates:/g,"magkakaiba ang nakasaad na matrikula sa mga nakaimbak na sanggunian:"],
    [/Please confirm the correct amount before paying\./g,"Pakikumpirma ang tamang halaga bago magbayad."], [/The total program cost cannot be calculated from the available curriculum information\./g,"Hindi matutukoy ang kabuuang halaga mula sa kasalukuyang impormasyon ng kurikulum."],
    [/no confirmed per-unit tuition recorded\./g,"walang kumpirmadong halaga ng matrikula bawat unit sa talaan."],
    [/Entrance exam fee listed in the school's records:/g,"Bayad sa entrance exam ayon sa talaan ng paaralan:"], [/Miscellaneous fees listed in the school's records:/g,"Miscellaneous fees ayon sa talaan ng paaralan:"], [/Adviser fee listed in the school's records:/g,"Bayad sa adviser ayon sa talaan ng paaralan:"], [/Laboratory fees listed in the school's records:/g,"Bayad sa laboratoryo ayon sa talaan ng paaralan:"],
    [/The records disagree; confirm before paying\./g,"Magkakaiba ang nasa mga talaan; kumpirmahin muna bago magbayad."], [/Rates may change; confirm with the Registrar\./g,"Maaaring magbago ang mga bayarin; kumpirmahin sa Registrar."],
    [/I don't have a confirmed .+? amount in the stored school records\. Please confirm it with the Program Chair or Registrar\./g,"Walang kumpirmadong halaga para sa bayaring ito sa mga nakaimbak na talaan. Pakikumpirma sa Program Chair o Registrar."],
    [/The stored records do not specify a confirmed tuition amount\. Please contact the Registrar\./g,"Walang kumpirmadong halaga ng matrikula sa mga talaan. Makipag-ugnayan sa Registrar."],
  ];
  return replacements.reduce((s,[a,b])=>s.replace(a,b),text);
}
