// Where website inquiries come from. INTERNAL: none of this is shown on the site.
//
// Sam's milestone (2026-12-20): prove the expanded site brings in at least one legitimate organic job
// for each service. A job counts only when ALL of these are true:
//   1. the inquiry came through the expanded site (it carries `site` below and was made after launch)
//   2. it came from an unpaid source (a channel in `organicChannels`)
//   3. the service was actually completed
//   4. the customer paid in full
// Jimmy records 3 and 4 in Supabase; the `organic_milestone` view does the rest (README, "Organic jobs").
//
// Unknown traffic is never counted as organic: a visitor with no referrer and no tags is "direct",
// and anyone who arrived through an ad at any point is "paid".

/** Stamped on every inquiry the expanded site sends, so older inquiries can never count. */
export const ATTRIBUTION_SITE = "2026-12-expansion";

export type Channel =
  | "organic_search"
  | "ai_assistant"
  | "organic_social"
  | "web_referral"
  | "email"
  | "paid"
  | "referral_program"
  | "campaign_other"
  | "direct"
  | "none";

/** Channels that count as organic, unpaid acquisition. Change this list and the SQL view together (db/migrations/005). */
export const organicChannels: Channel[] = ["organic_search", "ai_assistant", "organic_social", "web_referral"];

export const channelLabels: Record<Channel, string> = {
  organic_search: "Search engine, unpaid",
  ai_assistant: "AI assistant (ChatGPT, Perplexity and similar)",
  organic_social: "Social media, unpaid",
  web_referral: "A link on another website",
  email: "An email link",
  paid: "Paid ad",
  referral_program: "Referral program link",
  campaign_other: "A tagged link (not known to be organic)",
  direct: "Typed in or bookmarked (source unknown)",
  none: "No source recorded",
};

/** URL parameters that only ad platforms add. Any one of them makes the visit paid. */
export const paidClickIds = [
  "gclid",
  "gbraid",
  "wbraid",
  "dclid",
  "gad_source",
  "gad_campaignid",
  "msclkid",
  "ttclid",
  "li_fat_id",
  "twclid",
  "epik",
  "sccid",
] as const;

/** Click ids recorded for information only: Facebook adds fbclid to unpaid shares as well as ads. */
export const otherClickIds = ["fbclid"] as const;

export const trackedClickIds: readonly string[] = [...paidClickIds, ...otherClickIds];

/** utm_medium values that mean an ad. Compared lowercased. */
export const paidMediums = [
  "cpc",
  "ppc",
  "paid",
  "paidsearch",
  "paid_search",
  "paid-search",
  "paidsocial",
  "paid_social",
  "paid-social",
  "display",
  "cpm",
  "cpv",
  "banner",
  "retargeting",
  "remarketing",
  "affiliate",
  "ad",
  "ads",
  "sponsored",
  "lsa",
  "pmax",
];

/** utm_source values that mean an ad platform, whatever the medium says. */
export const paidSources = ["google_ads", "googleads", "adwords", "bing_ads", "microsoft_ads", "facebook_ads", "meta_ads", "lsa"];

/** Host patterns. A referrer matches when it is the domain or a subdomain of it. Google's own search
 *  domains (google.com, google.co.uk and so on) are matched separately, in lib/attribution/classify.ts. */
export const aiHosts = [
  "chatgpt.com",
  "chat.openai.com",
  "openai.com",
  "perplexity.ai",
  "claude.ai",
  "gemini.google.com",
  "bard.google.com",
  "copilot.microsoft.com",
  "edgeservices.bing.com",
  "you.com",
  "phind.com",
  "meta.ai",
  "grok.com",
  "kagi.com",
];

/** utm_source values that AI assistants add to links (ChatGPT adds utm_source=chatgpt.com). */
export const aiSources = ["chatgpt.com", "chatgpt", "openai", "perplexity", "perplexity.ai", "claude", "claude.ai", "gemini", "copilot"];

export const searchHosts = [
  "bing.com",
  "duckduckgo.com",
  "search.yahoo.com",
  "yahoo.com",
  "ecosia.org",
  "search.brave.com",
  "startpage.com",
  "yandex.com",
  "yandex.ru",
  "baidu.com",
  "search.aol.com",
  "ask.com",
  "qwant.com",
  // Android's Google app sends this as the referrer
  "com.google.android.googlequicksearchbox",
];

export const socialHosts = [
  "facebook.com",
  "fb.com",
  "instagram.com",
  "nextdoor.com",
  "reddit.com",
  "t.co",
  "x.com",
  "twitter.com",
  "linkedin.com",
  "lnkd.in",
  "youtube.com",
  "pinterest.com",
  "tiktok.com",
  "threads.net",
];

/** Email services. A visit from one of these is "email", not a website referral. */
export const emailHosts = ["mail.google.com", "com.google.android.gm", "outlook.live.com", "outlook.office.com", "mail.yahoo.com"];

/** Keystone's own addresses. A visit from one of them is a page change, not a new source. */
export const ownHosts = ["keystonegutterglow.com", "keystone-gutter-glow.vercel.app", "localhost", "127.0.0.1"];

/** How long a first visit is remembered in the visitor's browser before a new first visit starts. */
export const attributionDays = 30;
