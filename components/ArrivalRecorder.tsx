"use client";

import { useEffect } from "react";
import { recordVisit } from "@/lib/attribution/capture";

/** Notes how this visit arrived (lib/attribution/capture.ts). Renders nothing. */
export function ArrivalRecorder() {
  useEffect(() => {
    recordVisit();
  }, []);
  return null;
}
