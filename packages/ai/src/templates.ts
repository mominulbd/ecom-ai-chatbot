import type { Honorific } from "@ecom/contracts";
import type { ReplyRegister } from "./language.js";

type Key = "handoff" | "priceCheck" | "unavailable";

const T: Record<Key, Record<ReplyRegister, Record<Honorific, string>>> = {
  handoff: {
    bn: {
      apni: "ধন্যবাদ! আপনার বিষয়টি আমাদের একজন প্রতিনিধিকে জানিয়েছি, উনি শীঘ্রই আপনাকে উত্তর দেবেন। 🙏",
      tumi: "ধন্যবাদ! তোমার বিষয়টি আমাদের একজন প্রতিনিধিকে জানিয়েছি, উনি শীঘ্রই তোমাকে উত্তর দেবেন। 🙏",
    },
    banglish: {
      apni: "Dhonnobad! Apnar bishoyti amader ekjon representative ke janiyechi, uni shighroi apnake reply diben. 🙏",
      tumi: "Dhonnobad! Tomar bishoyti amader ekjon representative ke janiyechi, uni shighroi tomake reply diben. 🙏",
    },
    en: {
      apni: "Thank you! I've passed this to our team, and a team member will reply to you shortly. 🙏",
      tumi: "Thanks! I've passed this to our team, and a team member will reply to you shortly. 🙏",
    },
  },
  priceCheck: {
    bn: {
      apni: "একটু অপেক্ষা করুন, দামটা কনফার্ম করে জানাচ্ছি। আমাদের একজন প্রতিনিধি শীঘ্রই উত্তর দেবেন।",
      tumi: "একটু অপেক্ষা করো, দামটা কনফার্ম করে জানাচ্ছি। আমাদের একজন প্রতিনিধি শীঘ্রই উত্তর দেবেন।",
    },
    banglish: {
      apni: "Ektu opekkha korun, damta confirm kore janacchi. Amader ekjon representative shighroi reply diben.",
      tumi: "Ektu opekkha koro, damta confirm kore janacchi. Amader ekjon representative shighroi reply diben.",
    },
    en: {
      apni: "Let me confirm the details for you. A team member will reply shortly.",
      tumi: "Let me confirm the details for you. A team member will reply shortly.",
    },
  },
  unavailable: {
    bn: {
      apni: "দুঃখিত, এই মুহূর্তে উত্তর দিতে একটু সমস্যা হচ্ছে। আমাদের একজন প্রতিনিধি শীঘ্রই আপনাকে উত্তর দেবেন।",
      tumi: "দুঃখিত, এই মুহূর্তে উত্তর দিতে একটু সমস্যা হচ্ছে। আমাদের একজন প্রতিনিধি শীঘ্রই তোমাকে উত্তর দেবেন।",
    },
    banglish: {
      apni: "Dukkhito, ei muhurte reply dite ektu somossa hocche. Amader ekjon representative shighroi apnake reply diben.",
      tumi: "Dukkhito, ei muhurte reply dite ektu somossa hocche. Amader ekjon representative shighroi tomake reply diben.",
    },
    en: {
      apni: "Sorry, I'm having trouble answering right now. A team member will reply to you shortly.",
      tumi: "Sorry, I'm having trouble answering right now. A team member will reply to you shortly.",
    },
  },
};

export function template(key: Key, register: ReplyRegister, honorific: Honorific): string {
  return T[key][register][honorific];
}
