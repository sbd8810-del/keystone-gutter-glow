// Section anchors for the downspout rail and the mobile menu. Order = page order.

export interface NavItem {
  id: string;
  label: string;
}

export const homeSections: NavItem[] = [
  { id: "services", label: "What we do" },
  { id: "process", label: "How it’s done" },
  { id: "machine", label: "The equipment" },
  { id: "guards", label: "Gutter guards" },
  { id: "prices", label: "Prices" },
  { id: "work", label: "Before & after" },
  { id: "jimmy", label: "Meet Jimmy" },
  { id: "area", label: "Where we work" },
  { id: "faq", label: "Questions" },
];

export const BOOK_ID = "book";

export const firewoodSections: NavItem[] = [
  { id: "sizes", label: "Three sizes" },
  { id: "charges", label: "What changes the price" },
  { id: "delivery", label: "Delivery and rescheduling" },
];

export const ORDER_ID = "order";
