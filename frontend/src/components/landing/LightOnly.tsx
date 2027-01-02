"use client";

import { useLightOnly } from "@/lib/theme";

/** The landing page only comes in light, whatever theme the reader uses in the app */
export function LightOnly() {
  useLightOnly();
  return <span data-light-only hidden />;
}
