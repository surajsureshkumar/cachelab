"use server";

import { refresh } from "next/cache";
import { resetCounters } from "@/lib/fetch-counter";

export async function resetFetchCounters() {
  resetCounters();
  // refresh() re-renders so the panel shows zeroed counters, but keeps every
  // "use cache" entry warm. revalidatePath("/", "layout") would also discard all
  // cached data in the app. For a cold-cache measurement, restart the server.
  refresh();
}
