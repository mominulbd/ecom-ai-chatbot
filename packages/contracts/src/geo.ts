import { z } from "zod";

/** Bangladesh divisions. */
export const Division = z.enum(["dhaka", "chattogram", "rajshahi", "khulna", "barishal", "sylhet", "rangpur", "mymensingh"]);
export type Division = z.infer<typeof Division>;

export interface DistrictInfo {
  /** Stable code (technical id, always Latin). */
  code: string;
  bn: string;
  en: string;
  division: Division;
}

/** All 64 districts of Bangladesh. Used by delivery zones, order forms and the AI delivery-charge tool. */
export const BD_DISTRICTS = [
  // Dhaka division
  { code: "dhaka", bn: "ঢাকা", en: "Dhaka", division: "dhaka" },
  { code: "faridpur", bn: "ফরিদপুর", en: "Faridpur", division: "dhaka" },
  { code: "gazipur", bn: "গাজীপুর", en: "Gazipur", division: "dhaka" },
  { code: "gopalganj", bn: "গোপালগঞ্জ", en: "Gopalganj", division: "dhaka" },
  { code: "kishoreganj", bn: "কিশোরগঞ্জ", en: "Kishoreganj", division: "dhaka" },
  { code: "madaripur", bn: "মাদারীপুর", en: "Madaripur", division: "dhaka" },
  { code: "manikganj", bn: "মানিকগঞ্জ", en: "Manikganj", division: "dhaka" },
  { code: "munshiganj", bn: "মুন্সীগঞ্জ", en: "Munshiganj", division: "dhaka" },
  { code: "narayanganj", bn: "নারায়ণগঞ্জ", en: "Narayanganj", division: "dhaka" },
  { code: "narsingdi", bn: "নরসিংদী", en: "Narsingdi", division: "dhaka" },
  { code: "rajbari", bn: "রাজবাড়ী", en: "Rajbari", division: "dhaka" },
  { code: "shariatpur", bn: "শরীয়তপুর", en: "Shariatpur", division: "dhaka" },
  { code: "tangail", bn: "টাঙ্গাইল", en: "Tangail", division: "dhaka" },
  // Chattogram division
  { code: "bandarban", bn: "বান্দরবান", en: "Bandarban", division: "chattogram" },
  { code: "brahmanbaria", bn: "ব্রাহ্মণবাড়িয়া", en: "Brahmanbaria", division: "chattogram" },
  { code: "chandpur", bn: "চাঁদপুর", en: "Chandpur", division: "chattogram" },
  { code: "chattogram", bn: "চট্টগ্রাম", en: "Chattogram", division: "chattogram" },
  { code: "cumilla", bn: "কুমিল্লা", en: "Cumilla", division: "chattogram" },
  { code: "coxs-bazar", bn: "কক্সবাজার", en: "Cox's Bazar", division: "chattogram" },
  { code: "feni", bn: "ফেনী", en: "Feni", division: "chattogram" },
  { code: "khagrachhari", bn: "খাগড়াছড়ি", en: "Khagrachhari", division: "chattogram" },
  { code: "lakshmipur", bn: "লক্ষ্মীপুর", en: "Lakshmipur", division: "chattogram" },
  { code: "noakhali", bn: "নোয়াখালী", en: "Noakhali", division: "chattogram" },
  { code: "rangamati", bn: "রাঙ্গামাটি", en: "Rangamati", division: "chattogram" },
  // Rajshahi division
  { code: "bogura", bn: "বগুড়া", en: "Bogura", division: "rajshahi" },
  { code: "joypurhat", bn: "জয়পুরহাট", en: "Joypurhat", division: "rajshahi" },
  { code: "naogaon", bn: "নওগাঁ", en: "Naogaon", division: "rajshahi" },
  { code: "natore", bn: "নাটোর", en: "Natore", division: "rajshahi" },
  { code: "chapainawabganj", bn: "চাঁপাইনবাবগঞ্জ", en: "Chapainawabganj", division: "rajshahi" },
  { code: "pabna", bn: "পাবনা", en: "Pabna", division: "rajshahi" },
  { code: "rajshahi", bn: "রাজশাহী", en: "Rajshahi", division: "rajshahi" },
  { code: "sirajganj", bn: "সিরাজগঞ্জ", en: "Sirajganj", division: "rajshahi" },
  // Khulna division
  { code: "bagerhat", bn: "বাগেরহাট", en: "Bagerhat", division: "khulna" },
  { code: "chuadanga", bn: "চুয়াডাঙ্গা", en: "Chuadanga", division: "khulna" },
  { code: "jashore", bn: "যশোর", en: "Jashore", division: "khulna" },
  { code: "jhenaidah", bn: "ঝিনাইদহ", en: "Jhenaidah", division: "khulna" },
  { code: "khulna", bn: "খুলনা", en: "Khulna", division: "khulna" },
  { code: "kushtia", bn: "কুষ্টিয়া", en: "Kushtia", division: "khulna" },
  { code: "magura", bn: "মাগুরা", en: "Magura", division: "khulna" },
  { code: "meherpur", bn: "মেহেরপুর", en: "Meherpur", division: "khulna" },
  { code: "narail", bn: "নড়াইল", en: "Narail", division: "khulna" },
  { code: "satkhira", bn: "সাতক্ষীরা", en: "Satkhira", division: "khulna" },
  // Barishal division
  { code: "barguna", bn: "বরগুনা", en: "Barguna", division: "barishal" },
  { code: "barishal", bn: "বরিশাল", en: "Barishal", division: "barishal" },
  { code: "bhola", bn: "ভোলা", en: "Bhola", division: "barishal" },
  { code: "jhalokati", bn: "ঝালকাঠি", en: "Jhalokati", division: "barishal" },
  { code: "patuakhali", bn: "পটুয়াখালী", en: "Patuakhali", division: "barishal" },
  { code: "pirojpur", bn: "পিরোজপুর", en: "Pirojpur", division: "barishal" },
  // Sylhet division
  { code: "habiganj", bn: "হবিগঞ্জ", en: "Habiganj", division: "sylhet" },
  { code: "moulvibazar", bn: "মৌলভীবাজার", en: "Moulvibazar", division: "sylhet" },
  { code: "sunamganj", bn: "সুনামগঞ্জ", en: "Sunamganj", division: "sylhet" },
  { code: "sylhet", bn: "সিলেট", en: "Sylhet", division: "sylhet" },
  // Rangpur division
  { code: "dinajpur", bn: "দিনাজপুর", en: "Dinajpur", division: "rangpur" },
  { code: "gaibandha", bn: "গাইবান্ধা", en: "Gaibandha", division: "rangpur" },
  { code: "kurigram", bn: "কুড়িগ্রাম", en: "Kurigram", division: "rangpur" },
  { code: "lalmonirhat", bn: "লালমনিরহাট", en: "Lalmonirhat", division: "rangpur" },
  { code: "nilphamari", bn: "নীলফামারী", en: "Nilphamari", division: "rangpur" },
  { code: "panchagarh", bn: "পঞ্চগড়", en: "Panchagarh", division: "rangpur" },
  { code: "rangpur", bn: "রংপুর", en: "Rangpur", division: "rangpur" },
  { code: "thakurgaon", bn: "ঠাকুরগাঁও", en: "Thakurgaon", division: "rangpur" },
  // Mymensingh division
  { code: "jamalpur", bn: "জামালপুর", en: "Jamalpur", division: "mymensingh" },
  { code: "mymensingh", bn: "ময়মনসিংহ", en: "Mymensingh", division: "mymensingh" },
  { code: "netrokona", bn: "নেত্রকোনা", en: "Netrokona", division: "mymensingh" },
  { code: "sherpur", bn: "শেরপুর", en: "Sherpur", division: "mymensingh" },
] as const satisfies readonly DistrictInfo[];

export type DistrictCode = (typeof BD_DISTRICTS)[number]["code"];

export const DISTRICT_CODES = BD_DISTRICTS.map((d) => d.code) as unknown as readonly [DistrictCode, ...DistrictCode[]];

export const DistrictCode = z.enum(DISTRICT_CODES);

export function findDistrict(code: string): DistrictInfo | undefined {
  return BD_DISTRICTS.find((d) => d.code === code);
}
