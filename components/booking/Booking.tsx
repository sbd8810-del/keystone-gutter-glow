import { referralRules } from "@/content/referral";
import { site } from "@/content/site";
import styles from "./Booking.module.css";
import { BookingApp, type ReferralLink } from "./BookingApp";

/**
 * The booking section. `referral` is the referral page's version (/referred/<code>): $30 off a
 * gutter cleaning. `page` makes the heading the page's h1 (the /booking page).
 */
export function Booking({ referral, page }: { referral?: ReferralLink; page?: boolean }) {
  const Title = page ? "h1" : "h2";
  return (
    <section id="book" className={`${styles.booking} on-dark`} aria-labelledby="book-title">
      <div className={`wrap ${styles.wrap}`}>
        <header className={styles.intro}>
          <Title id="book-title">
            {referral ? `Book with $${referralRules.friendDiscount} off` : page ? "Book a visit, or ask for a quote" : "Book a visit"}
          </Title>
          <p className={styles.lede}>
            {referral
              ? "Pick your house and a day. It takes about two minutes, and there’s nothing to pay today."
              : "Pick any mix of gutter cleaning, window cleaning and gutter guards. Cleanings get a day, with nothing to pay today. For gutter guards, Jimmy sets up a date to measure and quote. Windows on large homes go to him for a price."}
          </p>
          <p className={styles.alt}>
            Rather do it by phone? Call or text Jimmy at <a href={site.phone.href}>{site.phone.display}</a>
            {referral ? ` and mention your referral code, ${referral.code}` : ""}.
          </p>
        </header>
        <BookingApp referral={referral} page={page} />
      </div>
    </section>
  );
}
