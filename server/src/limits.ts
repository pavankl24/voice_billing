// Each message costs money, so the server counts them: per shop, per customer number
// and in total for each day (India time). It also remembers which bill went where, so
// a bill is never sent twice on the same channel, even if the phone asks again.

/** The part of a Durable Object's storage used here (a Map in the tests). */
export interface Store {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<unknown>;
  list(options: { prefix: string }): Promise<Map<string, unknown>>;
}

export type Reserved = "ok" | "duplicate" | "limit";

export const indiaDay = (now: number) => new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);

/** Counts one message against `limit` a day. `once` = a message that may go only one time. */
export async function reserve(store: Store, day: string, limit: number, once?: string): Promise<Reserved> {
  if (once && (await store.get(`once:${once}`))) return "duplicate";
  const count = await store.get<{ day: string; n: number }>("count");
  const n = count?.day === day ? count.n : 0;
  if (count && count.day !== day) {
    // a new day: forget sent bills from before yesterday, so nothing piles up
    const old = indiaDay(Date.parse(`${day}T00:00:00Z`) - 24 * 3600_000);
    for (const [key, sentOn] of await store.list({ prefix: "once:" })) if ((sentOn as string) < old) await store.delete(key);
  }
  if (n >= limit) return "limit";
  await store.put("count", { day, n: n + 1 });
  if (once) await store.put(`once:${once}`, day);
  return "ok";
}

/** The message certainly didn't go: give the count back and let the bill be tried again. */
export async function release(store: Store, day: string, once?: string): Promise<void> {
  const count = await store.get<{ day: string; n: number }>("count");
  if (count?.day === day && count.n > 0) await store.put("count", { day, n: count.n - 1 });
  if (once) await store.delete(`once:${once}`);
}
