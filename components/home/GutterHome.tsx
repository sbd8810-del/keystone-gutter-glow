import { Area } from "@/components/area/Area";
import { Booking } from "@/components/booking/Booking";
import { Faq } from "@/components/faq/Faq";
import { Footer } from "@/components/footer/Footer";
import { GuardsSection } from "@/components/guards/GuardsSection";
import { Hero } from "@/components/hero/Hero";
import { Machine } from "@/components/machine/Machine";
import { MobileNav } from "@/components/nav/MobileNav";
import { Rail } from "@/components/nav/Rail";
import { Owner } from "@/components/owner/Owner";
import { Pricing } from "@/components/pricing/Pricing";
import { Process } from "@/components/process/Process";
import { ReferStrip } from "@/components/refer/ReferStrip";
import { ModeSwitch } from "@/components/season/ModeSwitch";
import { Services } from "@/components/services/Services";
import { Work } from "@/components/work/Work";
import { BOOK_ID, homeSections } from "@/content/nav";
import { modeLinks } from "@/content/season";
import { homeJsonLd } from "@/lib/schema";

// The home page: gutter and window cleaning, and gutter guards by quote. Lives at "/" normally,
// and at /gutters in firewood mode. Section order follows the rail: services, how it's done, the
// equipment, gutter guards, prices, then the proof (photos, Jimmy, the area, questions) and booking.

export function GutterHome() {
  const links = modeLinks();
  // One root element on purpose: on a page change Next scrolls to each top-level element in turn,
  // so with several of them (the footer last among those it can reach) the page lands at the bottom.
  return (
    <div>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <a className="skip" href={`#${BOOK_ID}`}>
        Skip to booking
      </a>
      <Rail items={homeSections} endId={BOOK_ID} endLabel="Book a cleaning" referLink planOffer />
      <MobileNav items={homeSections} endId={BOOK_ID} referLink firewoodHref={links?.firewoodHref} topSlot={links && <ModeSwitch links={links} current="gutter" />} />
      {links && <ModeSwitch links={links} current="gutter" floating />}
      <main id="main">
        <Hero />
        <Services />
        <Process />
        <Machine />
        <GuardsSection />
        <Pricing />
        <Work />
        <Owner />
        <Area />
        <Faq />
        <ReferStrip />
        <Booking />
      </main>
      <Footer />
      <script
        type="application/ld+json"
        // JSON.stringify output is safe here: it's built from our own content files.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd()).replace(/</g, "\\u003c") }}
      />
    </div>
  );
}
