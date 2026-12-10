/**
 * Transactional email templates (Bangla first, English below). Plain inline-styled HTML so every
 * client renders it (Gmail app is what most Bangladeshi sellers use). Every dynamic value is escaped.
 */
import type { MemberRole } from "@ecom/contracts";
import type { MailMessage } from "./mailer.js";

type Locale = "bn" | "en";

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

const BRAND = "#4f46e5"; // indigo-600

function layout(opts: { preheader: string; title: string; paragraphs: string[]; cta: { label: string; url: string }; footer: string[] }): string {
  const paragraphs = opts.paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155">${p}</p>`).join("");
  const footer = opts.footer.map((p) => `<p style="margin:0 0 8px;font-size:12px;line-height:1.6;color:#64748b">${p}</p>`).join("");
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(opts.title)}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Noto Sans Bengali','Inter',Segoe UI,Roboto,Arial,sans-serif">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(opts.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:32px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;border:1px solid #e2e8f0;overflow:hidden">
<tr><td style="background:${BRAND};padding:18px 28px;color:#ffffff;font-size:16px;font-weight:700;letter-spacing:.2px">Ecom AI Chat</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.4;color:#0f172a">${escapeHtml(opts.title)}</h1>
${paragraphs}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td style="border-radius:10px;background:${BRAND}">
<a href="${escapeHtml(opts.cta.url)}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none">${escapeHtml(opts.cta.label)}</a>
</td></tr></table>
<p style="margin:0 0 18px;font-size:12px;line-height:1.6;color:#64748b;word-break:break-all">${escapeHtml(opts.cta.url)}</p>
<hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0">
${footer}
</td></tr></table>
</td></tr></table>
</body></html>`;
}

const ROLE_LABEL: Record<Locale, Record<MemberRole, string>> = {
  bn: { owner: "মালিক", admin: "অ্যাডমিন", agent: "এজেন্ট" },
  en: { owner: "Owner", admin: "Admin", agent: "Agent" },
};

export function invitationEmail(input: {
  to: string;
  workspaceName: string;
  inviterName: string | null;
  role: MemberRole;
  url: string;
  locale: Locale;
  expiresInDays: number;
}): MailMessage {
  const ws = escapeHtml(input.workspaceName);
  const inviter = input.inviterName ? escapeHtml(input.inviterName) : null;
  const bnDays = String(input.expiresInDays).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)] ?? d);

  const bn = {
    title: `${input.workspaceName}-এ যোগ দেওয়ার আমন্ত্রণ`,
    lead: inviter
      ? `<strong>${inviter}</strong> আপনাকে <strong>${ws}</strong> ওয়ার্কস্পেসে <strong>${ROLE_LABEL.bn[input.role]}</strong> হিসেবে যোগ দিতে আমন্ত্রণ জানিয়েছেন।`
      : `আপনাকে <strong>${ws}</strong> ওয়ার্কস্পেসে <strong>${ROLE_LABEL.bn[input.role]}</strong> হিসেবে যোগ দিতে আমন্ত্রণ জানানো হয়েছে।`,
    body: "Ecom AI Chat-এ Messenger, Instagram আর WhatsApp-এর সব কাস্টমার মেসেজ এক জায়গায় দেখবেন, AI-এর সাথে মিলে উত্তর দেবেন আর অর্ডার নেবেন।",
    cta: "আমন্ত্রণ গ্রহণ করুন",
    expiry: `এই লিংকটি ${bnDays} দিন পর্যন্ত কাজ করবে। এই ইমেইল (${escapeHtml(input.to)}) দিয়ে সাইন ইন বা অ্যাকাউন্ট খুলে আমন্ত্রণটি গ্রহণ করুন।`,
    ignore: "আমন্ত্রণটি আপনার জন্য না হলে ইমেইলটি এড়িয়ে যান।",
  };
  const en = {
    title: `You're invited to join ${input.workspaceName}`,
    lead: inviter
      ? `<strong>${inviter}</strong> invited you to join <strong>${ws}</strong> as <strong>${ROLE_LABEL.en[input.role]}</strong>.`
      : `You've been invited to join <strong>${ws}</strong> as <strong>${ROLE_LABEL.en[input.role]}</strong>.`,
    body: "Ecom AI Chat brings Messenger, Instagram and WhatsApp conversations into one inbox, with AI that helps you reply and take orders.",
    cta: "Accept invitation",
    expiry: `This link works for ${input.expiresInDays} days. Sign in or sign up with ${escapeHtml(input.to)} to accept it.`,
    ignore: "If you weren't expecting this invitation, you can ignore this email.",
  };
  const [primary, secondary] = input.locale === "en" ? [en, bn] : [bn, en];

  const html = layout({
    preheader: primary.title,
    title: primary.title,
    paragraphs: [primary.lead, primary.body, `<span style="color:#64748b;font-size:13px">${secondary.lead}</span>`],
    cta: { label: primary.cta, url: input.url },
    footer: [primary.expiry, primary.ignore, secondary.expiry, secondary.ignore],
  });
  const strip = (s: string) => s.replace(/<[^>]+>/g, "");
  const text = [
    primary.title,
    "",
    strip(primary.lead),
    primary.body,
    "",
    `${primary.cta}: ${input.url}`,
    "",
    strip(primary.expiry),
    primary.ignore,
    "",
    "---",
    strip(secondary.lead),
    `${secondary.cta}: ${input.url}`,
  ].join("\n");

  return { to: input.to, subject: `${primary.title} · Ecom AI Chat`, html, text, tag: "invitation" };
}

export function passwordResetEmail(input: { to: string; name: string; url: string; locale: Locale }): MailMessage {
  const bn = {
    title: "পাসওয়ার্ড রিসেট করুন",
    lead: `হ্যালো ${escapeHtml(input.name)}, আপনার Ecom AI Chat অ্যাকাউন্টের পাসওয়ার্ড রিসেট করার অনুরোধ পেয়েছি।`,
    body: "নিচের বাটনে চাপ দিয়ে নতুন পাসওয়ার্ড দিন। লিংকটি ১ ঘণ্টা পর্যন্ত কাজ করবে।",
    cta: "নতুন পাসওয়ার্ড দিন",
    ignore: "আপনি অনুরোধ না করে থাকলে ইমেইলটি এড়িয়ে যান — পাসওয়ার্ড বদলাবে না।",
  };
  const en = {
    title: "Reset your password",
    lead: `Hi ${escapeHtml(input.name)}, we received a request to reset your Ecom AI Chat password.`,
    body: "Use the button below to choose a new password. The link works for 1 hour.",
    cta: "Choose a new password",
    ignore: "If you didn't ask for this, ignore this email — your password won't change.",
  };
  const [p, s] = input.locale === "en" ? [en, bn] : [bn, en];
  const html = layout({
    preheader: p.title,
    title: p.title,
    paragraphs: [p.lead, p.body],
    cta: { label: p.cta, url: input.url },
    footer: [p.ignore, s.title, s.ignore],
  });
  const strip = (x: string) => x.replace(/<[^>]+>/g, "");
  const text = [p.title, "", strip(p.lead), p.body, "", `${p.cta}: ${input.url}`, "", p.ignore, "", "---", s.title, `${s.cta}: ${input.url}`].join("\n");
  return { to: input.to, subject: `${p.title} · Ecom AI Chat`, html, text, tag: "password_reset" };
}

export function verifyEmailEmail(input: { to: string; name: string; url: string; locale: Locale }): MailMessage {
  const bn = {
    title: "আপনার ইমেইল নিশ্চিত করুন",
    lead: `হ্যালো ${escapeHtml(input.name)}, Ecom AI Chat-এ স্বাগতম!`,
    body: "নিচের বাটনে চাপ দিয়ে ইমেইল ঠিকানাটি নিশ্চিত করুন।",
    cta: "ইমেইল নিশ্চিত করুন",
    ignore: "আপনি অ্যাকাউন্ট না খুলে থাকলে ইমেইলটি এড়িয়ে যান।",
  };
  const en = {
    title: "Confirm your email",
    lead: `Hi ${escapeHtml(input.name)}, welcome to Ecom AI Chat!`,
    body: "Use the button below to confirm your email address.",
    cta: "Confirm email",
    ignore: "If you didn't create an account, ignore this email.",
  };
  const [p, s] = input.locale === "en" ? [en, bn] : [bn, en];
  const html = layout({
    preheader: p.title,
    title: p.title,
    paragraphs: [p.lead, p.body],
    cta: { label: p.cta, url: input.url },
    footer: [p.ignore, s.title, s.ignore],
  });
  const strip = (x: string) => x.replace(/<[^>]+>/g, "");
  const text = [p.title, "", strip(p.lead), p.body, "", `${p.cta}: ${input.url}`, "", p.ignore].join("\n");
  return { to: input.to, subject: `${p.title} · Ecom AI Chat`, html, text, tag: "verify_email" };
}
