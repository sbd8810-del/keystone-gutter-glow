import type { Metadata, Viewport } from "next";
import { FirewoodPage, firewoodMetadata, firewoodViewport } from "@/components/firewood/FirewoodPage";
import { GutterHome } from "@/components/home/GutterHome";
import { startingPrice } from "@/content/pricing";
import { getSiteMode } from "@/content/season";
import { windowStartingPrice } from "@/content/windows";

// "/" shows whichever business content/season.ts says is in season. Gutters and windows unless SITE_MODE says otherwise.

const description = `Gutters from $${startingPrice}, windows from $${windowStartingPrice} and guard installation by quote. Book in parts of Bucks County, Montgomery County and northern Philadelphia.`;

const gutterMetadata: Metadata = {
  title: { absolute: "Gutter & Window Cleaning in Bucks County, PA | Keystone Gutter Glow" },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Keystone Gutter Glow",
    title: "Keystone Gutter Glow | Gutter cleaning, windows and guards in PA",
    description,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Keystone Gutter Glow | Gutter cleaning, windows and guards in PA",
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
