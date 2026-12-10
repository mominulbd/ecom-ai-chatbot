import { BD_DISTRICTS, type DistrictInfo } from "@ecom/contracts";
import { and, deliveryZones, eq, type Tx } from "@ecom/db";

/** Common alternate spellings (old English names, Banglish) -> district code. */
const DISTRICT_ALIASES: Record<string, string> = {
  chittagong: "chattogram",
  chottogram: "chattogram",
  ctg: "chattogram",
  comilla: "cumilla",
  kumilla: "cumilla",
  barisal: "barishal",
  jessore: "jashore",
  josore: "jashore",
  bogra: "bogura",
  "coxs bazar": "coxs-bazar",
  "cox bazar": "coxs-bazar",
  coxsbazar: "coxs-bazar",
  coxbazar: "coxs-bazar",
  "chapai nawabganj": "chapainawabganj",
  chapai: "chapainawabganj",
  narshingdi: "narsingdi",
  norsingdi: "narsingdi",
  narayangonj: "narayanganj",
  gazipure: "gazipur",
  sylet: "sylhet",
  silet: "sylhet",
  mymensing: "mymensingh",
  moymonsingh: "mymensingh",
};

/** Dhaka-district areas customers often name instead of the district. */
const DHAKA_AREAS = [
  "dhaka", "mirpur", "uttara", "dhanmondi", "gulshan", "banani", "mohammadpur", "badda", "rampura", "motijheel", "jatrabari",
  "khilgaon", "bashundhara", "baridhara", "tejgaon", "farmgate", "mohakhali", "lalbagh", "old dhaka", "puran dhaka", "savar",
  "keraniganj", "demra", "shyamoli", "kallyanpur", "malibagh", "moghbazar", "shantinagar", "wari", "khilkhet", "cantonment",
  "pallabi", "kafrul", "adabor", "hazaribagh", "kamrangirchar", "dohar", "nawabganj dhaka", "ashulia", "dhamrai",
  "ঢাকা", "মিরপুর", "উত্তরা", "ধানমন্ডি", "গুলশান", "বনানী", "মোহাম্মদপুর", "বাড্ডা", "রামপুরা", "মতিঝিল", "যাত্রাবাড়ী",
  "খিলগাঁও", "বসুন্ধরা", "বারিধারা", "তেজগাঁও", "ফার্মগেট", "মহাখালী", "লালবাগ", "পুরান ঢাকা", "সাভার", "কেরানীগঞ্জ", "ডেমরা",
  "শ্যামলী", "মালিবাগ", "মগবাজার", "শান্তিনগর", "খিলক্ষেত", "পল্লবী", "আশুলিয়া", "ধামরাই",
];

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\b(district|zila|zilla|jela|sadar|city|town)\b/g, " ")
    .replace(/(জেলা|সদর|শহর)/gu, " ")
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length]!;
}

/** Resolves free text (Bangla, English, Banglish, district code or a Dhaka area) to a district. */
export function resolveDistrict(input: string): DistrictInfo | null {
  const t = norm(input);
  if (!t) return null;
  const byCode = (code: string) => BD_DISTRICTS.find((d) => d.code === code) ?? null;

  for (const d of BD_DISTRICTS) {
    if (t === d.code || t === norm(d.en) || t === d.bn || t === norm(d.en).replace(/\s+/g, "")) return d;
  }
  if (DISTRICT_ALIASES[t]) return byCode(DISTRICT_ALIASES[t]);

  // Containment: "mirpur 10, dhaka" / "চট্টগ্রাম সদর".
  for (const d of BD_DISTRICTS) {
    const en = norm(d.en);
    if (t.includes(d.bn) || new RegExp(`\\b${en.replace(/[-\s]+/g, "[-\\s]?")}\\b`).test(t)) return d;
  }
  for (const [alias, code] of Object.entries(DISTRICT_ALIASES)) if (new RegExp(`\\b${alias}\\b`).test(t)) return byCode(code);
  for (const area of DHAKA_AREAS) if (t.includes(area)) return byCode("dhaka");

  // Typos in English names.
  if (/^[a-z -]+$/.test(t) && t.length >= 5) {
    let best: { d: DistrictInfo; dist: number } | null = null;
    for (const d of BD_DISTRICTS) {
      const dist = levenshtein(t.replace(/\s+/g, ""), norm(d.en).replace(/\s+/g, ""));
      if (!best || dist < best.dist) best = { d, dist };
    }
    if (best && best.dist <= 2) return best.d;
  }
  return null;
}

export interface DeliveryQuote {
  district: { code: string; bn: string; en: string } | null;
  zone: { id: string; kind: string; name: string };
  chargeMinor: number;
  minDays: number | null;
  maxDays: number | null;
}

type ZoneRow = typeof deliveryZones.$inferSelect;

function toQuote(z: ZoneRow, d: DistrictInfo | null): DeliveryQuote {
  return {
    district: d ? { code: d.code, bn: d.bn, en: d.en } : null,
    zone: { id: z.id, kind: z.kind, name: z.name },
    chargeMinor: z.chargeMinor,
    minDays: z.minDays,
    maxDays: z.maxDays,
  };
}

/** Resolution: district override > inside_dhaka (district = dhaka) > outside_dhaka (schema doc in commerce.ts). */
export async function quoteDelivery(tx: Tx, workspaceId: string, district: DistrictInfo | null): Promise<{ quote: DeliveryQuote | null; options: DeliveryQuote[] }> {
  const zones = await tx
    .select()
    .from(deliveryZones)
    .where(and(eq(deliveryZones.workspaceId, workspaceId), eq(deliveryZones.isActive, true)));
  const inside = zones.find((z) => z.kind === "inside_dhaka");
  const outside = zones.find((z) => z.kind === "outside_dhaka");
  if (!district) {
    return { quote: null, options: [inside, outside].filter((z): z is ZoneRow => !!z).map((z) => toQuote(z, null)) };
  }
  const override = zones.find((z) => z.kind === "district" && z.district === district.code);
  const zone = override ?? (district.code === "dhaka" ? inside : outside) ?? null;
  return { quote: zone ? toQuote(zone, district) : null, options: [] };
}
