import type { Metadata, Viewport } from "next";
import { FirewoodPage, firewoodMetadata, firewoodViewport } from "@/components/firewood/FirewoodPage";
import { GutterHome } from "@/components/home/GutterHome";
import { serviceRadius } from "@/content/area";
import { planRules } from "@/content/plans";
import { startingPrice } from "@/content/pricing";
import { getSiteMode } from "@/content/season";
import { windowStartingPrice } from "@/content/windows";

// "/" shows whichever business content/season.ts says is in season. Gutters and windows unless SITE_MODE says otherwise.

const description = `Gutter cleaning by vacuum from $${startingPrice} and window cleaning by hand from $${windowStartingPrice}, within ${serviceRadius.miles} miles of Jamison, PA. Gutter guards by quote, with a free gutter cleaning. ${planRules.discountPercent}% off recurring plans. Pay after the job.`;

const gutterMetadata: Metadata = {
  title: { absolute: "Gutter & Window Cleaning in Bucks County, PA | Keystone Gutter Glow" },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Keystone Gutter Glow",
    title: "Gutter cleaning, window cleaning and gutter guards in Bucks County",
    description,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Gutter cleaning, window cleaning and gutter guards in Bucks County",
    description,
  },
};

export function generateMetadata(): Metadata {
  return getSiteMode() === "firewood" ? firewoodMetadata("/") : gutterMetadata;
}

export function generateViewport(): Viewport {
  return getSiteMode() === "firewood" ? firewoodViewport : {};
}

export default function HomePage() {
  return getSiteMode() === "firewood" ? <FirewoodPage /> : <GutterHome />;
}
