import { Refused } from "@/features/identity/domain/access";

/** A refusal (a bad date range, a site that is not yours) becomes a sentence on the page. */
export async function refusable<T>(work: () => Promise<T>): Promise<{ data: T; problem?: undefined } | { data?: undefined; problem: string }> {
  try {
    return { data: await work() };
  } catch (error) {
    if (error instanceof Refused) return { problem: error.message };
    throw error;
  }
}
