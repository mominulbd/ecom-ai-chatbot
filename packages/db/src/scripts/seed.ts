/**
 * Development / pilot seed. Idempotent:
 *  - always upserts the platform super-admin from SEED_SUPERADMIN_* env
 *  - creates the demo workspace "ডেমো শপ" (slug demo-shop) with Bangla catalog, conversations, orders,
 *    comments, knowledge, usage — only if it does not exist yet
 *  - upserts feature flags, model prices and the 6 L1 Bangla tutorials
 *
 *   pnpm db:seed
 */
import { fileURLToPath } from "node:url";
import { hashPassword } from "better-auth/crypto";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { ChannelHealth, MessageContent } from "@ecom/contracts";
import { FLAGS } from "@ecom/contracts";
import { createLogger, dbScriptEnvSchema, dhakaDate, loadEnv, uuidv7 } from "@ecom/shared";
import * as schema from "../schema/index.js";
import type { Tx } from "../client.js";
import { ensureWorkspaceDefaults } from "../defaults.js";

const log = createLogger({ service: "db-seed" });

const {
  users,
  accounts,
  platformAdmins,
  workspaces,
  members,
  channelConnections,
  contacts,
  contactIdentities,
  conversations,
  messages,
  notes,
  tags,
  conversationTags,
  comments,
  products,
  productVariants,
  productImages,
  deliveryZones,
  orders,
  orderItems,
  orderEvents,
  knowledgeItems,
  aiSettings,
  playbooks,
  llmUsage,
  modelPrices,
  usageCounters,
  featureFlags,
  tutorials,
  auditLogs,
  workspaceSequences,
} = schema;

const DEMO_SLUG = "demo-shop";
const now = Date.now();
const minutesAgo = (m: number) => new Date(now - m * 60_000);
const daysAgo = (d: number) => new Date(now - d * 86_400_000);
const taka = (n: number) => Math.round(n * 100);

async function upsertUser(tx: Tx, email: string, name: string, password: string): Promise<string> {
  const existing = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  let userId = existing[0]?.id;
  if (!userId) {
    userId = uuidv7();
    await tx.insert(users).values({ id: userId, email, name, emailVerified: true, locale: "bn" });
  }
  const hash = await hashPassword(password);
  const acct = await tx
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")))
    .limit(1);
  if (acct[0]) {
    await tx.update(accounts).set({ password: hash }).where(eq(accounts.id, acct[0].id));
  } else {
    await tx.insert(accounts).values({ userId, accountId: userId, providerId: "credential", password: hash });
  }
  return userId;
}

const healthy = (lastEventMinutesAgo: number): ChannelHealth => ({
  level: "healthy",
  checks: [
    { key: "token_valid", status: "ok", messageKey: null, detail: null, checkedAt: minutesAgo(30).toISOString() },
    { key: "webhook_subscribed", status: "ok", messageKey: null, detail: null, checkedAt: minutesAgo(30).toISOString() },
    { key: "recent_events", status: "ok", messageKey: null, detail: null, checkedAt: minutesAgo(30).toISOString() },
  ],
  lastEventAt: minutesAgo(lastEventMinutesAgo).toISOString(),
  lastErrorAt: null,
  lastError: null,
  whatsapp: null,
  checkedAt: minutesAgo(30).toISOString(),
});

async function seedPlatform(tx: Tx): Promise<void> {
  const flagRows = [
    { key: FLAGS.aiRepliesGlobal, description: "Global kill switch for AI replies", enabled: true, isKillSwitch: true },
    { key: FLAGS.aiRepliesWhatsapp, description: "AI replies on WhatsApp", enabled: true, isKillSwitch: true },
    { key: FLAGS.commentAutomation, description: "Comment -> public reply + DM automation", enabled: true, isKillSwitch: true },
    { key: FLAGS.voiceNotes, description: "Bangla voice-note transcription", enabled: true, isKillSwitch: false },
    { key: FLAGS.instagramChannel, description: "Instagram channel connect", enabled: true, isKillSwitch: false },
    { key: FLAGS.whatsappChannel, description: "WhatsApp Embedded Signup (Coexistence)", enabled: true, isKillSwitch: false },
  ];
  for (const f of flagRows) {
    await tx.insert(featureFlags).values({ ...f, rolloutPercent: 100 }).onConflictDoNothing();
  }

  // Placeholder prices (micro-USD per 1M tokens). VERIFY against provider pricing before relying on cost reports.
  const existingPrices = await tx.select({ id: modelPrices.id }).from(modelPrices).limit(1);
  if (!existingPrices[0]) {
    await tx.insert(modelPrices).values([
      { provider: "openai", model: "gpt-5-mini", inputPerMTokUsdMicros: 250_000, outputPerMTokUsdMicros: 2_000_000, cachedInputPerMTokUsdMicros: 25_000 },
      { provider: "openai", model: "gpt-5", inputPerMTokUsdMicros: 1_250_000, outputPerMTokUsdMicros: 10_000_000, cachedInputPerMTokUsdMicros: 125_000 },
      { provider: "openai", model: "gpt-5-nano", inputPerMTokUsdMicros: 50_000, outputPerMTokUsdMicros: 400_000, cachedInputPerMTokUsdMicros: 5_000 },
      { provider: "openai", model: "text-embedding-3-small", inputPerMTokUsdMicros: 20_000, outputPerMTokUsdMicros: 0 },
      { provider: "openai", model: "gpt-4o-mini-transcribe", inputPerMTokUsdMicros: 0, outputPerMTokUsdMicros: 0, perAudioMinuteUsdMicros: 3_000 },
      { provider: "anthropic", model: "claude-haiku-4-5", inputPerMTokUsdMicros: 1_000_000, outputPerMTokUsdMicros: 5_000_000, cachedInputPerMTokUsdMicros: 100_000 },
      { provider: "google", model: "gemini-2.5-flash", inputPerMTokUsdMicros: 300_000, outputPerMTokUsdMicros: 2_500_000 },
    ]);
  }

  const tutorialRows = [
    {
      slug: "intro-2-minutes",
      titleBn: "২ মিনিটে Ecom AI Chat",
      titleEn: "Ecom AI Chat in 2 minutes",
      descriptionBn: "AI কীভাবে আপনার পেজের মেসেজ, কমেন্ট আর অর্ডার সামলায় — এক নজরে।",
      descriptionEn: "How the AI handles your page messages, comments and orders — at a glance.",
      category: "getting_started",
      durationSec: 120,
      position: 1,
      placementKey: "home.welcome",
    },
    {
      slug: "connect-facebook-page",
      titleBn: "ফেসবুক পেজ কানেক্ট করুন",
      titleEn: "Connect your Facebook Page",
      descriptionBn: "Facebook Login দিয়ে পেজ কানেক্ট করা, মেসেঞ্জার ও কমেন্ট চালু করা।",
      descriptionEn: "Connect a Page with Facebook Login and turn on Messenger and comments.",
      category: "channels",
      durationSec: 180,
      position: 2,
      placementKey: "channels.facebook.connect",
    },
    {
      slug: "connect-instagram",
      titleBn: "ইনস্টাগ্রাম কানেক্ট করুন",
      titleEn: "Connect Instagram",
      descriptionBn: "ইনস্টাগ্রাম প্রফেশনাল অ্যাকাউন্ট কানেক্ট এবং \"Allow access to messages\" চালু করা।",
      descriptionEn: "Connect an Instagram professional account and turn on \"Allow access to messages\".",
      category: "channels",
      durationSec: 160,
      position: 3,
      placementKey: "channels.instagram.connect",
    },
    {
      slug: "connect-whatsapp-coexistence",
      titleBn: "WhatsApp Business অ্যাপ রেখেই WhatsApp কানেক্ট করুন",
      titleEn: "Connect WhatsApp without losing your Business app (Coexistence)",
      descriptionBn: "Embedded Signup, Coexistence এবং Meta-র মেসেজ ফি কীভাবে কাজ করে।",
      descriptionEn: "Embedded Signup, Coexistence and how Meta message fees work.",
      category: "channels",
      durationSec: 240,
      position: 4,
      placementKey: "channels.whatsapp.connect",
    },
    {
      slug: "add-products",
      titleBn: "প্রোডাক্ট যোগ করুন (ম্যানুয়াল ও CSV)",
      titleEn: "Add products (manual and CSV)",
      descriptionBn: "সাইজ/রং ভ্যারিয়েন্ট, স্টক আর ছবি সহ প্রোডাক্ট যোগ করা; CSV দিয়ে একসাথে ইমপোর্ট।",
      descriptionEn: "Add products with size/colour variants, stock and images; bulk import with CSV.",
      category: "products",
      durationSec: 210,
      position: 5,
      placementKey: "catalog.import",
    },
    {
      slug: "ai-persona-test-lab",
      titleBn: "AI-এর পারসোনা সেট করুন এবং টেস্ট ল্যাবে পরীক্ষা করুন",
      titleEn: "Set up your AI's persona and test it in Test Lab",
      descriptionBn: "টোন, আপনি/তুমি, রিপ্লাইয়ের ভাষা ঠিক করে টেস্ট ল্যাবে কাস্টমার সেজে চ্যাট করুন।",
      descriptionEn: "Pick tone, apni/tumi and reply language, then chat as a customer in Test Lab.",
      category: "ai_assistant",
      durationSec: 200,
      position: 6,
      placementKey: "ai.persona",
    },
  ];
  for (const t of tutorialRows) {
    await tx
      .insert(tutorials)
      .values({
        ...t,
        videoProvider: "youtube",
        // Placeholder until the real Bangla videos are recorded (product plan §7.5).
        videoUrl: `https://www.youtube.com/embed/placeholder-${t.slug}`,
        thumbnailUrl: null,
        status: "published",
        isNewUntil: daysAgo(-30),
      })
      .onConflictDoNothing();
  }
}

async function seedDemoWorkspace(tx: Tx, ownerId: string, agentId: string): Promise<void> {
  const existing = await tx.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.slug, DEMO_SLUG)).limit(1);
  if (existing[0]) {
    log.info({ workspaceId: existing[0].id }, "demo workspace exists; skipping demo content");
    return;
  }
  const ws = uuidv7();
  await tx.insert(workspaces).values({
    id: ws,
    name: "ডেমো শপ",
    slug: DEMO_SLUG,
    businessType: "fashion",
    phone: "01711000000",
    plan: "pilot",
    lastActiveAt: minutesAgo(3),
  });
  await tx.insert(members).values([
    { workspaceId: ws, userId: ownerId, role: "owner", availability: "online", lastActiveAt: minutesAgo(3) },
    { workspaceId: ws, userId: agentId, role: "agent", availability: "online", lastActiveAt: minutesAgo(10) },
  ]);
  await ensureWorkspaceDefaults(tx, ws, "ডেমো শপ", "fashion");
  await tx
    .update(aiSettings)
    .set({
      businessDescription: "ঢাকা ভিত্তিক মেয়েদের ও ছেলেদের পোশাকের অনলাইন শপ। থ্রি-পিস, শাড়ি, পাঞ্জাবি, কুর্তি ও হিজাব। ক্যাশ অন ডেলিভারি সারা দেশে।",
      tone: "warm",
      honorific: "apni",
      replyLanguage: "auto",
      customInstructions: "কাস্টমারকে সবসময় 'আপু' বা 'ভাইয়া' বলে সম্বোধন করবেন। দাম বলার সময় ডেলিভারি চার্জ আলাদা করে বলবেন।",
    })
    .where(eq(aiSettings.workspaceId, ws));
  await tx.update(playbooks).set({ enabled: true }).where(eq(playbooks.workspaceId, ws));

  // Delivery overrides (poisha).
  await tx.insert(deliveryZones).values([
    { workspaceId: ws, kind: "district", district: "gazipur", name: "গাজীপুর", chargeMinor: taka(100), minDays: 1, maxDays: 3 },
    { workspaceId: ws, kind: "district", district: "narayanganj", name: "নারায়ণগঞ্জ", chargeMinor: taka(100), minDays: 1, maxDays: 3 },
  ]);
  const zones = await tx.select().from(deliveryZones).where(eq(deliveryZones.workspaceId, ws));
  const insideDhaka = zones.find((z) => z.kind === "inside_dhaka")!;
  const outsideDhaka = zones.find((z) => z.kind === "outside_dhaka")!;

  /* ------------------------------- channels ------------------------------- */
  const chMessenger = uuidv7();
  const chComments = uuidv7();
  const chInstagram = uuidv7();
  const chWhatsapp = uuidv7();
  await tx.insert(channelConnections).values([
    { id: chMessenger, workspaceId: ws, type: "messenger", name: "ডেমো শপ", externalId: "100000000000001", webhookSubscribed: true, health: healthy(4), lastEventAt: minutesAgo(4), connectedBy: ownerId, scopes: ["pages_messaging", "pages_manage_metadata"] },
    { id: chComments, workspaceId: ws, type: "fb_comments", name: "ডেমো শপ", externalId: "100000000000001", webhookSubscribed: true, health: healthy(12), lastEventAt: minutesAgo(12), connectedBy: ownerId, scopes: ["pages_read_engagement", "pages_manage_engagement"] },
    { id: chInstagram, workspaceId: ws, type: "instagram", name: "demo.shop.bd", username: "demo.shop.bd", externalId: "17840000000000001", webhookSubscribed: true, health: healthy(25), lastEventAt: minutesAgo(25), connectedBy: ownerId, scopes: ["instagram_business_basic", "instagram_business_manage_messages"] },
    {
      id: chWhatsapp,
      workspaceId: ws,
      type: "whatsapp",
      name: "+880 1711-000000",
      externalId: "110000000000001",
      externalParentId: "120000000000001",
      webhookSubscribed: true,
      health: { ...healthy(40), whatsapp: { qualityRating: "GREEN", messagingTier: "TIER_250", coexistence: true, displayPhoneNumber: "+880 1711-000000" } },
      settings: { coexistence: true },
      lastEventAt: minutesAgo(40),
      connectedBy: ownerId,
    },
  ]);

  /* ------------------------------- products ------------------------------- */
  type V = { sku: string; title: string; options: Record<string, string>; price: number; compareAt?: number; stock: number };
  const productDefs: { name: string; category: string; description: string; optionNames: string[]; tags: string[]; variants: V[] }[] = [
    {
      name: "সুতির থ্রি-পিস (প্রিন্টেড)",
      category: "থ্রি-পিস",
      description: "১০০% সুতি কাপড়, আরামদায়ক ও গরমের জন্য উপযুক্ত। জামা, সালোয়ার ও ওড়না সহ।",
      optionNames: ["সাইজ"],
      tags: ["নতুন", "বেস্টসেলার"],
      variants: [
        { sku: "TP-COT-M", title: "M", options: { "সাইজ": "M" }, price: 1450, compareAt: 1650, stock: 12 },
        { sku: "TP-COT-L", title: "L", options: { "সাইজ": "L" }, price: 1450, compareAt: 1650, stock: 8 },
        { sku: "TP-COT-XL", title: "XL", options: { "সাইজ": "XL" }, price: 1550, compareAt: 1750, stock: 0 },
      ],
    },
    {
      name: "ঢাকাই জামদানি শাড়ি",
      category: "শাড়ি",
      description: "হাতে বোনা খাঁটি ঢাকাই জামদানি, ব্লাউজ পিস সহ। প্রতিটি শাড়ির ডিজাইন আলাদা।",
      optionNames: [],
      tags: ["প্রিমিয়াম"],
      variants: [{ sku: "SR-JAM-01", title: "Default", options: {}, price: 4800, stock: 5 }],
    },
    {
      name: "ছেলেদের সুতি পাঞ্জাবি",
      category: "পাঞ্জাবি",
      description: "নরম সুতি কাপড়ের পাঞ্জাবি, ঈদ ও যেকোনো অনুষ্ঠানের জন্য।",
      optionNames: ["সাইজ"],
      tags: ["ঈদ কালেকশন"],
      variants: [
        { sku: "PJ-COT-40", title: "40", options: { "সাইজ": "40" }, price: 1850, stock: 6 },
        { sku: "PJ-COT-42", title: "42", options: { "সাইজ": "42" }, price: 1850, stock: 9 },
        { sku: "PJ-COT-44", title: "44", options: { "সাইজ": "44" }, price: 1950, stock: 3 },
      ],
    },
    {
      name: "লেডিস কটন কুর্তি",
      category: "কুর্তি",
      description: "প্রতিদিনের ব্যবহারের জন্য হালকা ও স্টাইলিশ কুর্তি।",
      optionNames: ["রং", "সাইজ"],
      tags: [],
      variants: [
        { sku: "KR-RED-M", title: "লাল / M", options: { "রং": "লাল", "সাইজ": "M" }, price: 890, stock: 15 },
        { sku: "KR-RED-L", title: "লাল / L", options: { "রং": "লাল", "সাইজ": "L" }, price: 890, stock: 2 },
        { sku: "KR-BLU-M", title: "নীল / M", options: { "রং": "নীল", "সাইজ": "M" }, price: 890, stock: 10 },
        { sku: "KR-BLU-L", title: "নীল / L", options: { "রং": "নীল", "সাইজ": "L" }, price: 890, stock: 7 },
      ],
    },
    {
      name: "জর্জেট হিজাব",
      category: "হিজাব",
      description: "নরম জর্জেট কাপড়, ১০টি রঙে পাওয়া যায়।",
      optionNames: [],
      tags: [],
      variants: [{ sku: "HJ-GEO-01", title: "Default", options: {}, price: 350, stock: 40 }],
    },
    {
      name: "বাচ্চাদের কটন ফ্রক",
      category: "বাচ্চাদের পোশাক",
      description: "২-৮ বছরের বাচ্চাদের জন্য আরামদায়ক সুতি ফ্রক।",
      optionNames: ["বয়স"],
      tags: [],
      variants: [
        { sku: "FR-KID-2-4", title: "২-৪ বছর", options: { "বয়স": "২-৪ বছর" }, price: 750, stock: 11 },
        { sku: "FR-KID-5-8", title: "৫-৮ বছর", options: { "বয়স": "৫-৮ বছর" }, price: 820, stock: 4 },
      ],
    },
  ];

  const variantBySku = new Map<string, { id: string; productId: string; productName: string; title: string; price: number }>();
  for (const [i, def] of productDefs.entries()) {
    const productId = uuidv7();
    await tx.insert(products).values({
      id: productId,
      workspaceId: ws,
      name: def.name,
      description: def.description,
      category: def.category,
      tags: def.tags,
      optionNames: def.optionNames,
      createdAt: daysAgo(20 - i),
    });
    for (const [pos, v] of def.variants.entries()) {
      const variantId = uuidv7();
      await tx.insert(productVariants).values({
        id: variantId,
        workspaceId: ws,
        productId,
        sku: v.sku,
        title: v.title,
        options: v.options,
        priceMinor: taka(v.price),
        compareAtPriceMinor: v.compareAt ? taka(v.compareAt) : null,
        stockQty: v.stock,
        isDefault: pos === 0,
        position: pos,
      });
      variantBySku.set(v.sku, { id: variantId, productId, productName: def.name, title: v.title, price: v.price });
    }
    await tx.insert(productImages).values({
      workspaceId: ws,
      productId,
      url: `https://placehold.co/800x800/EEF2FF/4F46E5/png?text=${encodeURIComponent(def.category)}`,
      position: 0,
    });
  }

  /* --------------------------------- tags --------------------------------- */
  const tagIds = { newCustomer: uuidv7(), confirmed: uuidv7(), complaint: uuidv7(), vip: uuidv7() };
  await tx.insert(tags).values([
    { id: tagIds.newCustomer, workspaceId: ws, name: "নতুন কাস্টমার", color: "#4F46E5" },
    { id: tagIds.confirmed, workspaceId: ws, name: "অর্ডার কনফার্ম", color: "#059669" },
    { id: tagIds.complaint, workspaceId: ws, name: "অভিযোগ", color: "#DC2626" },
    { id: tagIds.vip, workspaceId: ws, name: "VIP", color: "#D97706" },
  ]);

  /* ------------------------ contacts + conversations ----------------------- */
  type Msg = { dir: "inbound" | "outbound"; sender: "customer" | "ai" | "agent" | "system"; text: string; at: Date; userId?: string; content?: MessageContent };
  interface ConvDef {
    name: string;
    phone?: string;
    district?: string;
    address?: string;
    channel: "messenger" | "instagram" | "whatsapp";
    externalUserId: string;
    status: "open" | "pending" | "closed";
    aiMode: "ai" | "human";
    assignee?: string;
    handoffReason?: string;
    handoffSummary?: string;
    unread: number;
    tags: string[];
    msgs: Msg[];
  }
  const channelIdFor = { messenger: chMessenger, instagram: chInstagram, whatsapp: chWhatsapp } as const;

  const convDefs: ConvDef[] = [
    {
      name: "রহিমা আক্তার",
      phone: "01712345678",
      district: "dhaka",
      address: "বাসা ১২, রোড ৫, মিরপুর ১০, ঢাকা",
      channel: "messenger",
      externalUserId: "6100000000000001",
      status: "open",
      aiMode: "ai",
      unread: 0,
      tags: [tagIds.confirmed],
      msgs: [
        { dir: "inbound", sender: "customer", text: "আসসালামু আলাইকুম, সুতির থ্রি-পিসটার দাম কত?", at: minutesAgo(42) },
        { dir: "outbound", sender: "ai", text: "ওয়ালাইকুম আসসালাম আপু! সুতির থ্রি-পিস (প্রিন্টেড) এর দাম ৳১,৪৫০ (M ও L সাইজ)। XL সাইজ এই মুহূর্তে স্টকে নেই। ঢাকার ভিতরে ডেলিভারি চার্জ ৳৭০। কোন সাইজটি নিতে চান?", at: minutesAgo(41) },
        { dir: "inbound", sender: "customer", text: "M সাইজ একটা দিন। মিরপুর ১০ এ পাঠাবেন", at: minutesAgo(38) },
        { dir: "outbound", sender: "ai", text: "অর্ডার কনফার্ম করার জন্য আপনার নাম, মোবাইল নম্বর ও পূর্ণ ঠিকানা দিন প্লিজ।", at: minutesAgo(37) },
        { dir: "inbound", sender: "customer", text: "রহিমা আক্তার, 01712345678, বাসা ১২, রোড ৫, মিরপুর ১০", at: minutesAgo(35) },
        {
          dir: "outbound",
          sender: "ai",
          text: "ধন্যবাদ আপু! আপনার অর্ডার #1001 কনফার্ম হয়েছে। মোট ৳১,৫২০ (ক্যাশ অন ডেলিভারি)। ১-২ দিনের মধ্যে পৌঁছে যাবে।",
          at: minutesAgo(34),
        },
      ],
    },
    {
      name: "তানভীর হাসান",
      channel: "instagram",
      externalUserId: "17841400000000002",
      status: "open",
      aiMode: "ai",
      unread: 1,
      tags: [tagIds.newCustomer],
      msgs: [
        { dir: "inbound", sender: "customer", text: "vai panjabi 42 size ase?", at: minutesAgo(18) },
        { dir: "outbound", sender: "ai", text: "Ji bhaiya, 42 size er cotton panjabi stock e ase, dam ৳1,850. Order korte chaile apnar nam, phone number ar address din 😊", at: minutesAgo(17) },
        { dir: "inbound", sender: "customer", text: "Chittagong e delivery charge koto?", at: minutesAgo(5) },
      ],
    },
    {
      name: "নুসরাত জাহান",
      phone: "01819876543",
      district: "chattogram",
      channel: "whatsapp",
      externalUserId: "8801819876543",
      status: "open",
      aiMode: "human",
      handoffReason: "complaint",
      handoffSummary: "কাস্টমার গত সপ্তাহের অর্ডারে (জামদানি শাড়ি) ভুল রঙ পেয়েছেন এবং রিটার্ন/এক্সচেঞ্জ চান। রেগে আছেন।",
      unread: 2,
      tags: [tagIds.complaint],
      msgs: [
        { dir: "inbound", sender: "customer", text: "আমি যে শাড়ি অর্ডার করেছিলাম সেটার রঙ ভুল এসেছে!", at: minutesAgo(15) },
        {
          dir: "outbound",
          sender: "ai",
          text: "দুঃখিত আপু, এমন হওয়ার জন্য আন্তরিকভাবে ক্ষমাপ্রার্থী। আমাদের টিমের একজন এখনই আপনার সাথে কথা বলবেন।",
          at: minutesAgo(14),
        },
        { dir: "outbound", sender: "system", text: "AI কথোপকথনটি মানুষের কাছে হস্তান্তর করেছে", at: minutesAgo(14), content: { type: "event", event: "handoff", params: { reason: "complaint" } } },
        { dir: "inbound", sender: "customer", text: "কবে এক্সচেঞ্জ করে দিবেন?", at: minutesAgo(9) },
        { dir: "inbound", sender: "customer", text: "দ্রুত জানান প্লিজ", at: minutesAgo(8) },
      ],
    },
    {
      name: "ফারহানা ইসলাম",
      channel: "messenger",
      externalUserId: "6100000000000004",
      status: "pending",
      aiMode: "human",
      assignee: agentId,
      unread: 0,
      tags: [tagIds.vip],
      msgs: [
        { dir: "inbound", sender: "customer", text: "১০টা হিজাব একসাথে নিলে কোনো ডিসকাউন্ট আছে?", at: minutesAgo(130) },
        { dir: "outbound", sender: "agent", userId: agentId, text: "জি আপু, ১০টা নিলে ১০% ছাড় দিতে পারবো। কোন কোন রঙ লাগবে জানাবেন?", at: minutesAgo(120) },
      ],
    },
    {
      name: "সাকিব আহমেদ",
      phone: "01556677889",
      district: "gazipur",
      address: "টঙ্গী, গাজীপুর",
      channel: "messenger",
      externalUserId: "6100000000000005",
      status: "closed",
      aiMode: "ai",
      unread: 0,
      tags: [],
      msgs: [
        { dir: "inbound", sender: "customer", text: "পাঞ্জাবিটা পেয়েছি, অনেক সুন্দর হয়েছে। ধন্যবাদ!", at: daysAgo(2) },
        { dir: "outbound", sender: "ai", text: "আপনার ভালো লাগায় আমরা খুব খুশি ভাইয়া! আবারও কেনাকাটার আমন্ত্রণ রইলো 😊", at: new Date(daysAgo(2).getTime() + 60_000) },
      ],
    },
  ];

  const contactIdsByName = new Map<string, string>();
  const conversationIdsByName = new Map<string, string>();
  for (const def of convDefs) {
    const contactId = uuidv7();
    const identityId = uuidv7();
    const conversationId = uuidv7();
    const channelConnectionId = channelIdFor[def.channel];
    const firstAt = def.msgs[0]!.at;
    const last = def.msgs[def.msgs.length - 1]!;
    const lastCustomer = [...def.msgs].reverse().find((m) => m.sender === "customer");
    contactIdsByName.set(def.name, contactId);
    conversationIdsByName.set(def.name, conversationId);

    await tx.insert(contacts).values({
      id: contactId,
      workspaceId: ws,
      displayName: def.name,
      phone: def.phone ?? null,
      district: def.district ?? null,
      address: def.address ?? null,
      lastSeenAt: lastCustomer?.at ?? null,
      createdAt: firstAt,
    });
    await tx.insert(contactIdentities).values({
      id: identityId,
      workspaceId: ws,
      contactId,
      channelConnectionId,
      channelType: def.channel,
      externalUserId: def.externalUserId,
      lastInboundAt: lastCustomer?.at ?? null,
      createdAt: firstAt,
    });
    await tx.insert(conversations).values({
      id: conversationId,
      workspaceId: ws,
      contactId,
      contactIdentityId: identityId,
      channelConnectionId,
      channel: def.channel,
      status: def.status,
      aiMode: def.aiMode,
      aiPausedReason: def.aiMode === "human" ? (def.handoffReason ? "handoff" : "takeover") : null,
      handoffReason: def.handoffReason ?? null,
      handoffSummary: def.handoffSummary ?? null,
      handoffAt: def.handoffReason ? minutesAgo(14) : null,
      assigneeUserId: def.assignee ?? null,
      lastMessageAt: last.at,
      lastMessagePreview: last.text.slice(0, 140),
      lastMessageDirection: last.dir,
      lastCustomerMessageAt: lastCustomer?.at ?? null,
      unreadCount: def.unread,
      closedAt: def.status === "closed" ? last.at : null,
      createdAt: firstAt,
    });
    for (const [i, m] of def.msgs.entries()) {
      await tx.insert(messages).values({
        workspaceId: ws,
        conversationId,
        channelConnectionId,
        direction: m.dir,
        senderType: m.sender,
        senderUserId: m.userId ?? null,
        origin: m.dir === "outbound" ? "app" : null,
        content: m.content ?? { type: "text", text: m.text },
        text: m.text,
        externalId: m.sender === "system" ? null : `m_seed_${conversationId}_${i}`,
        deliveryStatus: m.dir === "inbound" ? "delivered" : m.sender === "system" ? "sent" : "read",
        aiMeta:
          m.sender === "ai"
            ? { model: "gpt-5-mini", confidence: 0.86, toolCalls: [{ name: "search_products", ok: true }], sources: [], verifier: { passed: true, issues: [] }, latencyMs: 2100 }
            : null,
        sentAt: m.at,
        createdAt: m.at,
      });
    }
    if (def.tags.length) {
      await tx.insert(conversationTags).values(def.tags.map((tagId) => ({ workspaceId: ws, conversationId, tagId })));
    }
  }

  await tx.insert(notes).values({
    workspaceId: ws,
    conversationId: conversationIdsByName.get("নুসরাত জাহান")!,
    authorUserId: ownerId,
    body: "অর্ডার #998 চেক করেছি — প্যাকিংয়ে ভুল হয়েছে। নতুন শাড়ি কাল কুরিয়ারে যাবে, রিটার্ন চার্জ আমরা দেবো।",
    createdAt: minutesAgo(6),
  });

  /* --------------------------------- orders -------------------------------- */
  const makeOrder = async (o: {
    number: number;
    contactName: string;
    phone: string;
    address: string;
    district: string;
    zone: typeof insideDhaka;
    items: { sku: string; qty: number }[];
    status: "draft" | "confirmed" | "delivered";
    source: "messenger" | "instagram" | "manual";
    createdByType: "ai" | "user";
    at: Date;
  }) => {
    const orderId = uuidv7();
    const lines = o.items.map((it) => {
      const v = variantBySku.get(it.sku)!;
      return { v, qty: it.qty, line: taka(v.price) * it.qty };
    });
    const subtotal = lines.reduce((s, l) => s + l.line, 0);
    const delivery = o.zone.chargeMinor;
    await tx.insert(orders).values({
      id: orderId,
      workspaceId: ws,
      number: o.number,
      status: o.status,
      source: o.source,
      contactId: contactIdsByName.get(o.contactName) ?? null,
      conversationId: conversationIdsByName.get(o.contactName) ?? null,
      customerName: o.contactName,
      customerPhone: o.phone,
      shippingAddress: o.address,
      district: o.district,
      deliveryZoneId: o.zone.id,
      subtotalMinor: subtotal,
      deliveryChargeMinor: delivery,
      totalMinor: subtotal + delivery,
      createdByType: o.createdByType,
      createdByUserId: o.createdByType === "user" ? ownerId : null,
      confirmedAt: o.status === "draft" ? null : o.at,
      deliveredAt: o.status === "delivered" ? new Date(o.at.getTime() + 2 * 86_400_000) : null,
      createdAt: o.at,
    });
    await tx.insert(orderItems).values(
      lines.map((l) => ({
        workspaceId: ws,
        orderId,
        productId: l.v.productId,
        variantId: l.v.id,
        productName: l.v.productName,
        variantTitle: l.v.title === "Default" ? null : l.v.title,
        sku: [...variantBySku.entries()].find(([, x]) => x.id === l.v.id)?.[0] ?? null,
        unitPriceMinor: taka(l.v.price),
        quantity: l.qty,
        lineTotalMinor: l.line,
      })),
    );
    const events: { from: "draft" | "confirmed" | "shipped" | null; to: "draft" | "confirmed" | "shipped" | "delivered" }[] =
      o.status === "draft"
        ? [{ from: null, to: "draft" }]
        : o.status === "confirmed"
          ? [{ from: null, to: "confirmed" }]
          : [
              { from: null, to: "confirmed" },
              { from: "confirmed", to: "shipped" },
              { from: "shipped", to: "delivered" },
            ];
    await tx.insert(orderEvents).values(
      events.map((e, i) => ({
        workspaceId: ws,
        orderId,
        fromStatus: e.from,
        toStatus: e.to,
        actorType: (i === 0 ? o.createdByType : "user") as "ai" | "user",
        actorUserId: i === 0 && o.createdByType === "ai" ? null : ownerId,
        createdAt: new Date(o.at.getTime() + i * 86_400_000),
      })),
    );
  };

  await makeOrder({
    number: 1001,
    contactName: "রহিমা আক্তার",
    phone: "01712345678",
    address: "বাসা ১২, রোড ৫, মিরপুর ১০, ঢাকা",
    district: "dhaka",
    zone: insideDhaka,
    items: [{ sku: "TP-COT-M", qty: 1 }],
    status: "confirmed",
    source: "messenger",
    createdByType: "ai",
    at: minutesAgo(34),
  });
  await makeOrder({
    number: 1002,
    contactName: "সাকিব আহমেদ",
    phone: "01556677889",
    address: "টঙ্গী, গাজীপুর",
    district: "gazipur",
    zone: zones.find((z) => z.district === "gazipur") ?? outsideDhaka,
    items: [{ sku: "PJ-COT-42", qty: 1 }],
    status: "delivered",
    source: "messenger",
    createdByType: "ai",
    at: daysAgo(5),
  });
  await makeOrder({
    number: 1003,
    contactName: "তানভীর হাসান",
    phone: "01911223344",
    address: "আগ্রাবাদ, চট্টগ্রাম",
    district: "chattogram",
    zone: outsideDhaka,
    items: [{ sku: "PJ-COT-42", qty: 2 }],
    status: "draft",
    source: "instagram",
    createdByType: "ai",
    at: minutesAgo(4),
  });
  await tx
    .update(workspaceSequences)
    .set({ value: 1003 })
    .where(and(eq(workspaceSequences.workspaceId, ws), eq(workspaceSequences.name, "order")));

  /* -------------------------------- comments -------------------------------- */
  const post = {
    postExternalId: "100000000000001_200000000000001",
    postPermalink: "https://www.facebook.com/100000000000001/posts/200000000000001",
    postPreview: "🌸 নতুন কালেকশন! সুতির প্রিন্টেড থ্রি-পিস মাত্র ৳১,৪৫০। সারা দেশে ক্যাশ অন ডেলিভারি।",
  };
  await tx.insert(comments).values([
    {
      workspaceId: ws,
      channelConnectionId: chComments,
      channel: "fb_comments",
      ...post,
      externalId: "200000000000001_300000000000001",
      authorExternalId: "6100000000000101",
      authorName: "মিতু রহমান",
      text: "দাম কত?",
      intent: "price_query",
      publicReplyText: "ইনবক্স চেক করুন, বিস্তারিত পাঠিয়েছি ✅",
      publicReplyBy: "ai",
      publicRepliedAt: minutesAgo(11),
      privateReplyText: "আসসালামু আলাইকুম আপু! প্রিন্টেড থ্রি-পিসের দাম ৳১,৪৫০। কোন সাইজ লাগবে জানাবেন?",
      privateReplyBy: "ai",
      privateRepliedAt: minutesAgo(11),
      commentedAt: minutesAgo(12),
    },
    {
      workspaceId: ws,
      channelConnectionId: chComments,
      channel: "fb_comments",
      ...post,
      externalId: "200000000000001_300000000000002",
      authorExternalId: "6100000000000102",
      authorName: "Sharmin Sultana",
      text: "inbox plz",
      intent: "order_intent",
      commentedAt: minutesAgo(3),
    },
    {
      workspaceId: ws,
      channelConnectionId: chComments,
      channel: "fb_comments",
      ...post,
      externalId: "200000000000001_300000000000003",
      authorExternalId: "6100000000000103",
      authorName: "Free Offer BD",
      text: "ফ্রি তে আইফোন পেতে এখানে ক্লিক করুন www.example-spam.xyz",
      intent: "spam",
      isHidden: true,
      commentedAt: minutesAgo(60),
    },
  ]);

  /* -------------------------------- knowledge -------------------------------- */
  await tx.insert(knowledgeItems).values(
    [
      ["ডেলিভারি কতদিনে পাবো?", "ঢাকার ভিতরে ১-২ দিন এবং ঢাকার বাইরে ২-৪ দিনের মধ্যে ডেলিভারি দেওয়া হয়।"],
      ["রিটার্ন বা এক্সচেঞ্জ করা যাবে?", "প্রোডাক্ট হাতে পাওয়ার ৩ দিনের মধ্যে ট্যাগ সহ অব্যবহৃত অবস্থায় থাকলে এক্সচেঞ্জ করা যাবে। ভুল প্রোডাক্ট পেলে রিটার্ন চার্জ আমরা বহন করি।"],
      ["পেমেন্ট কীভাবে করবো?", "সারা দেশে ক্যাশ অন ডেলিভারি। প্রোডাক্ট হাতে পেয়ে ডেলিভারি ম্যানকে টাকা দেবেন।"],
      ["থ্রি-পিসের সাইজ চার্ট কী?", "M: বুক ৩৮\", লম্বা ৪৪\"; L: বুক ৪০\", লম্বা ৪৫\"; XL: বুক ৪২\", লম্বা ৪৬\"।"],
      ["আপনাদের শোরুম আছে?", "আমাদের কোনো শোরুম নেই, শুধু অনলাইনে বিক্রি করি। মিরপুর ১০-এ আমাদের ওয়্যারহাউস থেকে ডেলিভারি হয়।"],
    ].map(([question, answer]) => ({ workspaceId: ws, question: question!, answer: answer!, createdBy: ownerId, embeddingStatus: "pending" as const })),
  );

  /* ---------------------------------- usage ---------------------------------- */
  for (let d = 0; d < 14; d++) {
    const day = dhakaDate(daysAgo(d));
    const replies = d === 0 ? 37 : 40 + ((d * 17) % 45);
    await tx.insert(usageCounters).values([
      { workspaceId: ws, day, metric: "ai_replies", value: replies },
      { workspaceId: ws, day, metric: "messages_in", value: Math.round(replies * 1.6) },
      { workspaceId: ws, day, metric: "messages_out", value: Math.round(replies * 1.2) },
    ]);
  }
  await tx.insert(llmUsage).values(
    Array.from({ length: 12 }, (_, i) => ({
      workspaceId: ws,
      purpose: "reply",
      provider: "openai",
      model: "gpt-5-mini",
      inputTokens: 2400 + i * 30,
      outputTokens: 180 + i * 5,
      cachedInputTokens: 1800,
      costUsdMicros: 1_100 + i * 20,
      latencyMs: 1800 + i * 40,
      isReply: true,
      createdAt: minutesAgo(5 + i * 20),
    })),
  );

  await tx.insert(auditLogs).values({
    workspaceId: ws,
    actorType: "user",
    actorUserId: ownerId,
    action: "workspace.created",
    targetType: "workspace",
    targetId: ws,
    createdAt: daysAgo(21),
  });

  log.info({ workspaceId: ws }, "demo workspace seeded");
}

export async function runSeed(): Promise<void> {
  const env = loadEnv(dbScriptEnvSchema);
  const client = postgres(env.DATABASE_MIGRATION_URL ?? env.DATABASE_URL, { max: 1, onnotice: () => {} });
  const db = drizzle(client, { schema });
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.bypass_rls', 'on', true)`);
      const adminId = await upsertUser(tx as unknown as Tx, env.SEED_SUPERADMIN_EMAIL, env.SEED_SUPERADMIN_NAME, env.SEED_SUPERADMIN_PASSWORD);
      await tx.insert(platformAdmins).values({ userId: adminId, role: "super_admin" }).onConflictDoUpdate({
        target: platformAdmins.userId,
        set: { role: "super_admin" },
      });
      log.info({ email: env.SEED_SUPERADMIN_EMAIL }, "super-admin ready");

      if (env.NODE_ENV === "production") {
        await seedPlatform(tx as unknown as Tx);
        log.info("production: skipping demo workspace");
        return;
      }
      const ownerId = await upsertUser(tx as unknown as Tx, "demo@ecomaichat.local", "রাকিব হোসেন", env.SEED_DEMO_PASSWORD);
      const agentId = await upsertUser(tx as unknown as Tx, "agent@ecomaichat.local", "সুমাইয়া খান", env.SEED_DEMO_PASSWORD);
      await seedPlatform(tx as unknown as Tx);
      await seedDemoWorkspace(tx as unknown as Tx, ownerId, agentId);
    });
    log.info(
      env.NODE_ENV === "production"
        ? "seed complete (platform data only)"
        : "seed complete (demo login: demo@ecomaichat.local / SEED_DEMO_PASSWORD)",
    );
  } finally {
    await client.end({ timeout: 5 });
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  runSeed().catch((err: unknown) => {
    log.error({ err }, "seed failed");
    process.exit(1);
  });
}
