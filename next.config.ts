import type { NextConfig } from "next";
import { resolveDatabaseUrl } from "./db/env";

// Map Neon’s db_* integration vars → DATABASE_URL for Prisma during build.
resolveDatabaseUrl();

function r2RemotePatterns(): NonNullable<
  NonNullable<NextConfig["images"]>["remotePatterns"]
> {
  const raw = process.env.R2_PUBLIC_URL?.trim();
  if (!raw) return [];
  try {
    const url = new URL(raw);
    const protocol = url.protocol === "http:" ? "http" : "https";
    return [
      {
        protocol,
        hostname: url.hostname,
        pathname: "/**",
      },
    ];
  } catch {
    return [];
  }
}

/**
 * Crawlers that get page metadata (title, description, canonical, JSON-LD in
 * <head>) before the body instead of streamed after it. Next's default list,
 * which already covers Google's and Bing's renderers, plus AI search crawlers:
 * they read raw HTML and would otherwise miss metadata streamed in late.
 */
const HTML_LIMITED_BOTS = new RegExp(
  [
    // Next.js default (next/dist/shared/lib/router/utils/html-bots.js)
    "[\\w-]-Google|Google-[\\w-]|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight",
    // AI search / assistant crawlers
    "GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-SearchBot|Claude-User|PerplexityBot|Perplexity-User|MistralAI-User|Meta-ExternalAgent|cohere-ai|YouBot|Amazonbot",
  ].join("|"),
  "i"
);

const nextConfig: NextConfig = {
  htmlLimitedBots: HTML_LIMITED_BOTS,
  turbopack: {
    root: process.cwd(),
  },
  images: {
    // Serve images as-is from /public and R2 instead of through Vercel's
    // Image Optimization, whose plan quota ran out: new images got
    // 402 OPTIMIZED_IMAGE_REQUEST_PAYMENT_REQUIRED and showed as broken.
    // Uploads are already small (median ~34KB), so little is lost.
    unoptimized: true,
    remotePatterns: r2RemotePatterns(),
    dangerouslyAllowSVG: false,
    contentDispositionType: "inline",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  experimental: {
    serverActions: {
      // Product reels up to 25MB (+ form overhead)
      bodySizeLimit: "32mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            // Geolocation: the BOX NOW locker map's "Near me" button.
            value: "camera=(), microphone=(), geolocation=(self), payment=()",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              // React dev tooling needs eval; production builds don't.
              // googletagmanager.com: Google Analytics, after cookie consent.
              process.env.NODE_ENV === "production"
                ? "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com"
                : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https:",
              "font-src 'self' data:",
              "media-src 'self' https: blob:",
              "connect-src 'self' https:",
              // TikTok's embed player on product pages (loads on tap).
              "frame-src 'self' https://www.tiktok.com",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "object-src 'none'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
