// The server's storage, kept in memory for the tests.
import * as account from "./account";
import type { Store } from "./limits";
import type { Accounts } from "./plans";

export const memory = (): Store => {
  const m = new Map<string, unknown>();
  return {
    get: async (k) => m.get(k) as never,
    put: async (k, v) => void m.set(k, v),
    delete: async (k) => m.delete(k),
    list: async ({ prefix }) => new Map([...m].filter(([k]) => k.startsWith(prefix))),
  };
};

export function memoryAccounts(now: () => number): Accounts {
  const shops = new Map<string, Store>();
  const of = (shop: string) => shops.get(shop) ?? shops.set(shop, memory()).get(shop)!;
  return {
    open: (s) => account.openAccount(of(s), now()),
    setSubscription: (s, token, sub) => account.setSubscription(of(s), now(), token, sub),
    addPack: (s, purchase, messages) => account.addPack(of(s), now(), purchase, messages),
    takeCredit: (s) => account.takeCredit(of(s), now()),
    giveCredit: (s) => account.giveCredit(of(s), now()),
    forget: (s) => account.forget(of(s), now()),
  };
}
