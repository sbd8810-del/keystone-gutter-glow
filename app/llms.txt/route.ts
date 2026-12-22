import { llmsText } from "@/lib/llms";

// /llms.txt, built at build time from content/ (lib/llms.ts).

export const dynamic = "force-static";

export function GET() {
  return new Response(llmsText(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
