import type { Metadata, Viewport } from "next";
import { FirewoodPage, firewoodMetadata, firewoodViewport } from "@/components/firewood/FirewoodPage";
import { GutterHome } from "@/components/home/GutterHome";
import { startingPrice } from "@/content/pricing";
import { getSiteMode } from "@/content/season";
import { windowStartingPrice } from "@/content/windows";

// "/" shows whichever business content/season.ts says is in season. Gutters and windows unless SITE_MODE says otherwise.

const description = `Gutter cleaning from $${startingPrice}, window cleaning from $${windowStartingPrice}, and gutter guard installation in Jamison and Bucks County, PA. Book cleanings or request a guard quote.`;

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
