import type { RequestErrors } from "@/lib/requests/validate";
import type { Notice, OwnerStatus } from "@/lib/notify/notice";

// Thin client for POST /api/requests (quote and gutter guard requests).

export interface SavedRequest {
  ref: string;
  kind: "quote" | "guards";
  services: string[];
  /** Gutter guards: when the 24-hour reply is due */
  respondBy: string | null;
  email: string;
  demo: boolean;
  /** Whether the customer's own email went out */
  customerEmail?: "sent" | "failed" | "off";
}

export type RequestResult =
  /** `owner` and `notice` go to finishDelivery (lib/notify/notice.ts) */
  | { kind: "ok"; request: SavedRequest; owner: OwnerStatus; notice: Notice | null }
  | { kind: "invalid"; errors: RequestErrors }
  | { kind: "error"; message: string };

export async function submitRequest(body: Record<string, unknown>): Promise<RequestResult> {
  let res: Response;
  try {
    res = await fetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    return { kind: "error", message: "We couldn't reach the server. Check your connection and try again." };
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 201 && data.request) {
    return {
      kind: "ok",
      request: { ...(data.request as SavedRequest), customerEmail: data.customerEmail as SavedRequest["customerEmail"] },
      owner: data.owner as OwnerStatus,
      notice: (data.notice as Notice | null | undefined) ?? null,
    };
  }
  if (res.status === 400 && data.errors) return { kind: "invalid", errors: data.errors as RequestErrors };
  return { kind: "error", message: String(data.error ?? "Something went wrong. Please try again.") };
}
