// Deletes the shop's Opeska account: what the server knows, the online backup, then the
// login itself. In that order, so a failure half-way can simply be tried again.
import { clearLearning } from "../ml/learning";
import { deleteLogin } from "./auth";
import { keepPlan } from "./plan";
import { askServer, serverReady } from "./server";
import { resetAll } from "./store";

export async function deleteAccount(uid: string, eraseThisPhone: boolean): Promise<void> {
  if (!navigator.onLine) throw new Error("Deleting needs the internet. Connect and try again.");
  if (serverReady) await askServer("/account/delete", {});
  const { deleteBackup } = await import("./cloudSync");
  await deleteBackup(uid);
  await deleteLogin();
  keepPlan(uid, null);
  if (eraseThisPhone) {
    resetAll();
    await clearLearning();
  }
}
