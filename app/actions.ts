"use server";

import { revalidatePath } from "next/cache";
import { resetCounters } from "@/lib/fetch-counter";

export async function resetFetchCounters() {
  resetCounters();
  revalidatePath("/", "layout");
}
