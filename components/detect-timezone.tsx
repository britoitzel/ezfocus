"use client";

import { useEffect } from "react";
import { saveDetectedTimezone } from "@/app/(app)/settings/actions";

// Rendered only until the student's timezone has been saved once.
export function DetectTimezone() {
  useEffect(() => {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // If this fails, it simply runs again on the next visit.
    saveDetectedTimezone(timezone).catch(() => {});
  }, []);
  return null;
}
