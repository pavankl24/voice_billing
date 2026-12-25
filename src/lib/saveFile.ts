// Gives the shopkeeper a file: a download in a browser; on Android, where the web view
// can't download, the phone's own share sheet (Drive, WhatsApp, email, Files).
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { Capacitor } from "@capacitor/core";

export async function saveFile(name: string, text: string, type = "application/x-ndjson"): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    // closing the share sheet without choosing an app is not an error
    await Share.share({ files: [uri] }).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
