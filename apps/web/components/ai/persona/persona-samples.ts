import type { Honorific, Tone } from "@ecom/contracts";

/**
 * Sample AI replies for the persona preview. These are examples of the AI's *output* in a given reply
 * language (not UI chrome), so they are written in that language regardless of the UI locale.
 */
export type SampleLanguage = "bn" | "banglish" | "en";

export const SAMPLE_CUSTOMER: Record<SampleLanguage, string> = {
  bn: "আপু, এই ড্রেসটার দাম কত? M সাইজ আছে?",
  banglish: "apu eta koto taka? M size ache?",
  en: "Hi, how much is this dress? Is size M available?",
};

type ByHonorific = Record<Honorific, string>;

const BN: Record<Tone, ByHonorific> = {
  friendly: {
    apni: "জি আপু, ড্রেসটার দাম ৳১,২৫০ 😊 M সাইজ স্টকে আছে। অর্ডার করতে চাইলে আপনার নাম আর ঠিকানা দিন!",
    tumi: "হ্যাঁ আপু, ড্রেসটার দাম ৳১,২৫০ 😊 M সাইজ আছে। অর্ডার করতে চাইলে তোমার নাম আর ঠিকানা দাও!",
  },
  professional: {
    apni: "আসসালামু আলাইকুম। ড্রেসটির মূল্য ৳১,২৫০, M সাইজ বর্তমানে স্টকে আছে। অর্ডার নিশ্চিত করতে অনুগ্রহ করে আপনার নাম ও ঠিকানা জানান।",
    tumi: "আসসালামু আলাইকুম। ড্রেসটির মূল্য ৳১,২৫০, M সাইজ স্টকে আছে। অর্ডার করতে তোমার নাম ও ঠিকানা জানাও।",
  },
  warm: {
    apni: "জানতে চাওয়ার জন্য অনেক ধন্যবাদ আপু 🌸 ড্রেসটার দাম ৳১,২৫০, আর আপনার জন্য M সাইজ রাখা আছে। নেবেন?",
    tumi: "জানতে চাওয়ার জন্য অনেক ধন্যবাদ আপু 🌸 ড্রেসটার দাম ৳১,২৫০, আর তোমার জন্য M সাইজ রাখা আছে। নেবে?",
  },
  energetic: {
    apni: "দারুণ চয়েস আপু! 🔥 মাত্র ৳১,২৫০, M সাইজ রেডি! এখনই অর্ডার কনফার্ম করে দিই? 🚀",
    tumi: "দারুণ চয়েস আপু! 🔥 মাত্র ৳১,২৫০, M সাইজ রেডি! এখনই অর্ডার কনফার্ম করে দিই? 🚀",
  },
};

const BANGLISH: Record<Tone, ByHonorific> = {
  friendly: {
    apni: "Ji apu, dress tar dam ৳1,250 😊 M size stock e ache. Order korte chaile apnar nam ar thikana din!",
    tumi: "Haan apu, dress tar dam ৳1,250 😊 M size ache. Order korte chaile tomar nam ar thikana dao!",
  },
  professional: {
    apni: "Assalamu alaikum. Dress tir mullo ৳1,250, M size stock e ache. Order confirm korte apnar nam o thikana janan.",
    tumi: "Assalamu alaikum. Dress tir mullo ৳1,250, M size stock e ache. Order korte tomar nam o thikana janao.",
  },
  warm: {
    apni: "Jante chawar jonno onek dhonnobad apu 🌸 Dam ৳1,250, apnar jonno M size rakha ache. Neben?",
    tumi: "Jante chawar jonno onek dhonnobad apu 🌸 Dam ৳1,250, tomar jonno M size rakha ache. Nebe?",
  },
  energetic: {
    apni: "Darun choice apu! 🔥 Matro ৳1,250, M size ready! Ekhoni order confirm kore dei? 🚀",
    tumi: "Darun choice apu! 🔥 Matro ৳1,250, M size ready! Ekhoni order confirm kore dei? 🚀",
  },
};

const EN: Record<Tone, string> = {
  friendly: "Hi! The dress is ৳1,250 😊 Size M is in stock. Share your name and address and I'll place the order!",
  professional: "Hello. The dress is priced at ৳1,250 and size M is currently in stock. Please share your name and delivery address to confirm the order.",
  warm: "Thank you so much for asking 🌸 The dress is ৳1,250 and we have size M ready for you. Would you like it?",
  energetic: "Great pick! 🔥 Just ৳1,250 and size M is ready to go! Shall I confirm your order now? 🚀",
};

export function sampleReply(tone: Tone, honorific: Honorific, language: SampleLanguage): string {
  if (language === "en") return EN[tone];
  return (language === "bn" ? BN : BANGLISH)[tone][honorific];
}
