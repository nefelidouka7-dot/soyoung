import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/utils";

/** Private or per-visitor pages: nothing for a search engine there. */
const PRIVATE = [
  "/admin",
  "/account",
  "/api",
  "/checkout",
  "/cart",
  "/wishlist",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];

/**
 * AI search and assistant crawlers, named so it's explicit they're welcome:
 * being cited when someone asks ChatGPT, Claude, Perplexity or Gemini "where
 * to buy Korean cosmetics in Greece" is the point.
 */
const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "Meta-ExternalAgent",
  "MistralAI-User",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      { userAgent: AI_CRAWLERS, allow: "/", disallow: PRIVATE },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: absoluteUrl(),
  };
}
