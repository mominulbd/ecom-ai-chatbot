/**
 * Script / register detection for customer messages: Bangla script, Banglish (romanized Bangla) or English.
 * Cheap and deterministic (research/09 §1.2): Unicode block U+0980-U+09FF ratio for Bangla script, then a
 * lexicon vote between common Banglish and English function words for Latin text.
 */

export type DetectedLanguage = "bn" | "banglish" | "en" | "mixed";

export interface LanguageDetection {
  /** null when the text has no letters (emoji, numbers, stickers). */
  language: DetectedLanguage | null;
  /** Share of letters in Bangla script (0..1). */
  banglaRatio: number;
  banglishHits: number;
  englishHits: number;
}

/** Bangla letters and signs; excludes Bangla digits (U+09E6-09EF) and currency/number signs (U+09F2-09FB). */
const BANGLA_LETTER = /[\u0980-\u09E5\u09F0\u09F1]/u;
const LATIN_LETTER = /[A-Za-z]/;

/** Frequent romanized-Bangla words in BD f-commerce chats (several spellings each). */
const BANGLISH_WORDS = new Set(
  `ami amra amar amake amader apni apnar apnara apnake apnader tumi tomar tomake tui tor vai bhai vaiya bhaiya vaia
  apu apa afa dada didi bon koto kto koto koi kothay kothai kobe keno kemon kmn kivabe kibhabe kibabe kise kisu kichu kisu
  dam daam taka takar takay tk ache ase achhe asen achen nai nei naki kina ki kii eta ota oita eita eitar etar otar oi ei
  ekta ekti duita duto dui tin char pach pac hobe hbe hoy hoi hoise hoyeche hoyse hoilo holo hole hobena korbo korte kore
  korun koren korben korechi korsi korlam dite diben deben diyen dao den dibo dichi disi deya dewa chai cai chaisi chaichi
  lagbe lagbo lage pabo paben pai painai jabe jai jaben jacche jasse niye nite nibo nobo nilam thik ok accha acha achha
  kintu abar ekhon akhon ajke aj kal kalke shob sob sb onek valo bhalo valoi sundor khub ar aro theke porjonto jonno jnno
  dhonnobad dhonnobaad dhanyabad bolben bolen bolo janaben jante janan janaben pathan pathiye pathaben pathan deliveri
  jodi tahole tahle tobe chilo achi tumar apner amr apnr kotodin koydin koyta kotota rong lal nil kalo sada sobuj holud
  golapi kapor jama shari sari panjabi juta bag size koto? hoye geche gese ashe ashbe asbe dekhan dekhte dekhi dekhaben
  na ha haa hae ji jii accha tik thikache bujhlam bujhi bujhte mone hoy parben parbo parbe pari parina hocche hosse dorkar dorkar lagbe valobasa sathe shathe`
    .split(/\s+/)
    .filter(Boolean),
);

/** English function/commerce words unlikely in Banglish. Neutral loanwords (price, order, size, delivery) are omitted. */
const ENGLISH_WORDS = new Set(
  `the is are was were be been do does did you your yours have has had what how much many please want need can could
  would will should this that these those there here for of and with it its my me i am hello hi hey thanks thank
  available send give when where which why who any still get buy cost shipping deliver an if not don't dont can't cant
  i'm im it's whats what's about from they them their our we us just like same also only more less than very really
  know tell show looking interested`
    .split(/\s+/)
    .filter(Boolean),
);

/** Strips URLs, mentions, emails and emoji so they don't skew the counts. */
function clean(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\S+@\S+\.\S+/g, " ")
    .replace(/@\w+/g, " ");
}

export function detectLanguage(input: string): LanguageDetection {
  const text = clean(input ?? "");
  let bn = 0;
  let latin = 0;
  for (const ch of text) {
    if (BANGLA_LETTER.test(ch)) bn++;
    else if (LATIN_LETTER.test(ch)) latin++;
  }
  const letters = bn + latin;
  if (letters === 0) return { language: null, banglaRatio: 0, banglishHits: 0, englishHits: 0 };

  const banglaRatio = bn / letters;
  const latinWords = (text.toLowerCase().match(/[a-z][a-z']*/g) ?? []).map((w) => w.replace(/'+$/, ""));
  let banglishHits = 0;
  let englishHits = 0;
  for (const w of latinWords) {
    if (BANGLISH_WORDS.has(w)) banglishHits++;
    else if (ENGLISH_WORDS.has(w)) englishHits++;
  }

  let language: DetectedLanguage;
  if (banglaRatio >= 0.6) language = "bn";
  else if (banglaRatio >= 0.25) language = "mixed";
  else if (banglishHits > englishHits) language = "banglish";
  else if (englishHits > 0) language = "en";
  // Latin text with no lexicon hits: short Banglish-looking tokens ("dam?", "kmn") are rarer than English
  // product words ("price?", "size xl"), so default to English.
  else language = "en";

  return { language, banglaRatio, banglishHits, englishHits };
}

export type ReplyRegister = "bn" | "banglish" | "en";

/**
 * Chooses the reply register. A fixed workspace setting wins; "auto" mirrors the latest customer message that
 * has letters (mixed resolves to Bangla script when it carries a meaningful share of Bangla letters).
 */
export function resolveReplyLanguage(setting: "auto" | ReplyRegister, customerTexts: string[]): { register: ReplyRegister; detected: DetectedLanguage | null } {
  let detected: DetectedLanguage | null = null;
  let ratio = 0;
  for (let i = customerTexts.length - 1; i >= 0; i--) {
    const d = detectLanguage(customerTexts[i] ?? "");
    if (d.language) {
      detected = d.language;
      ratio = d.banglaRatio;
      break;
    }
  }
  if (setting !== "auto") return { register: setting, detected };
  if (detected === "bn" || detected === "banglish" || detected === "en") return { register: detected, detected };
  if (detected === "mixed") return { register: ratio >= 0.4 ? "bn" : "banglish", detected };
  return { register: "bn", detected };
}
