// Short references people can read over the phone: KGG-7F3K2 (bookings), KGR- (requests), KGP- (plans).
// No 0/O, 1/I/L or U.

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

export function makeRef(prefix: "KGG" | "KGR" | "KGP"): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return `${prefix}-` + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}
