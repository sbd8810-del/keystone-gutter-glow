import type { NextConfig } from "next";
import { indexingAllowed } from "./lib/deploy";
import { getSiteMode } from "./content/season";

// `frame-ancestors` stops the site being framed for clickjacking. Scripts aren't restricted here
// because Next's inline scripts would need a nonce on every page, which rules out static pages.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The dev badge sits bottom-left, right on top of the rail's phone number and the mobile Menu button.
  devIndicators: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async redirects() {
    // Pages that moved. Old links, bookmarks and flyers keep working. On any host.
    const gutterHome = getSiteMode() === "firewood" ? "/gutters" : "/";
    const moved = [
      // Jimmy renamed the referral page (2026-11-19). Must match content/referral.ts `referralPaths.refer`.
      { source: "/refer", destination: "/referrals", permanent: true },
      // Older website URLs still reported by Search Console. Send visitors to the
      // equivalent current content, not a generic homepage or an unrelated service.
      { source: "/cancellation-policy", destination: "/terms#cancelling", permanent: true },
      { source: "/cookie-policy", destination: "/privacy#advertising-and-cookies", permanent: true },
      { source: "/contact", destination: `${gutterHome}#jimmy`, permanent: true },
      { source: "/pricing", destination: `${gutterHome}#prices`, permanent: true },
    ];
    // Vercel only. Once SITE_URL names the custom domain, the production *.vercel.app addresses send
    // people and search engines there permanently. API routes are left alone so webhooks configured
    // with the old address keep working. Previews (VERCEL_ENV=preview) are never redirected. Other
    // hosts have no .vercel.app address; their own address is handled in the host's settings (README).
    const site = process.env.SITE_URL?.replace(/\/$/, "");
    if (!site || process.env.VERCEL_ENV !== "production") return moved;
    return [
      ...moved,
      {
        source: "/:path((?!api/).*)",
        has: [{ type: "host", value: "(?<sub>.+)\\.vercel\\.app" }],
        destination: `${site}/:path`,
        permanent: true,
      },
    ];
  },
  async headers() {
    const noindex = { key: "X-Robots-Tag", value: "noindex, nofollow" };
    return [
      {
        source: "/:path*",
        // Previews, test copies and local runs stay out of Google entirely, files included.
        // The live site doesn't send it (lib/deploy.ts, `indexingAllowed`).
        headers: [...securityHeaders, ...(indexingAllowed() ? [] : [noindex])],
      },
      // The booking APIs answer with data, not pages, so they're never listed, even on the live site.
      { source: "/api/:path*", headers: [noindex] },
    ];
  },
};

export default nextConfig;
