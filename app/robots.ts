import type { MetadataRoute } from "next";
import { allowIndexing, publicUrl } from "@/lib/env";

// Keep the existing crawl policy: do not block routes, so crawlers can read their
// page-level noindex and response headers. Only the indexable site advertises its
// sitemap, which helps search engines discover new service URLs after expansion.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    ...(allowIndexing ? { sitemap: `${publicUrl}/sitemap.xml` } : {}),
  };
}
