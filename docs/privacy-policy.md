> **Draft — review before publishing; not legal advice.**
> Fill in every `[bracketed]` item, check each statement against the released app, and host the final
> version at a public URL (Google Play needs a link to it in the store listing and inside the app).

# Opeska — Privacy Policy

**App:** Opeska (Android package `in.lekka.app`) — Kannada voice billing for kirana shops
**Developer:** [developer / business name]
**Contact:** [contact email]
**Last updated:** [date]

Opeska is a billing and khata (credit) app for shopkeepers. This policy explains what information the
app handles, where it is kept, and the choices you have. In short: **your shop's data is kept on your
phone and, if you sign in, backed up to your own private online account that only you can open**. We
do not show ads, we do not sell data, and the app has no analytics or tracking tools.

## 1. Information stored on your phone

When you use Opeska, the following is saved **on your phone** (in the app's storage, IndexedDB):

- bills, items and prices;
- your customers' names and phone numbers, as you enter them;
- khata (credit) balances.

Without sign-in (or with cloud backup turned off) this data never leaves the phone. If you uninstall
the app or clear its data, it is deleted from the phone.

## 1a. Cloud backup (when signed in)

When you sign in, Opeska backs up the data listed above (bills, items and prices, customers' names and
phone numbers, khata balances) and the shop settings (shop name, UPI ID) to **Google Cloud Firestore**,
a Firebase database service, so that it is not lost with the phone and comes back when you sign in on
another phone. Your owner PIN, voice recordings, voiceprints and learning data are **not** backed up.

- The backup is stored under your own account. Security rules allow **only you, signed in**, to read
  or change it; other Opeska users cannot see it.
- Data is encrypted in transit (HTTPS) and at rest by Google Cloud.
- You can turn cloud backup off at any time in Settings → Account → Cloud backup. To delete the backup,
  [describe how: in-app option / web page / email to [contact email]].
- Data location: [Firestore region chosen when the project is created, e.g. asia-south1 (Mumbai)].

## 2. Optional sign-in

You can use Opeska without signing in. If you choose to sign in, sign-in is handled by **Firebase
Authentication**, a Google service, using either:

- your **Google account**, or
- your **phone number**, verified with a one-time code (OTP) sent by SMS.

Firebase processes the sign-in details (for example your Google account identity or your phone
number) to sign you in. Google's handling of this data is described in the
[Firebase privacy information](https://firebase.google.com/support/privacy) and the
[Google Privacy Policy](https://policies.google.com/privacy).

To delete your sign-in account, [describe how: in-app option / web page / email to [contact email]].

## 3. Microphone and voice billing

Opeska uses the microphone **only for voice billing, and only while the app is open** and you are
using it.

- **Speech recognition on the phone.** Your speech is turned into text by your phone's speech
  recogniser. On Android this is normally Google's speech service, and its handling of audio is
  governed by the [Google Privacy Policy](https://policies.google.com/privacy), not by Opeska.
- **Optional Opeska speech server.** A shop can choose to run Opeska's own speech server on the shop's
  own computer. In that case the audio is sent to that computer, processed in memory and **not
  stored**.

## 4. Optional "Save voice clips" (off by default)

If you turn on **Save voice clips**, the app keeps your recordings together with the corrected text
**on your phone**. They stay there until you, the shopkeeper, choose to export them (for example, to
help improve Kannada speech recognition). Nothing is exported automatically. You can turn the
setting off at any time.

## 5. Optional shopkeeper voice set-up (voiceprint)

If you set up your voice, Opeska creates a **voiceprint**: a set of numbers calculated from the
shopkeeper's voice. It is **not an audio recording**. It is used so that the app listens to the
shopkeeper and ignores customers' voices. The voiceprint is stored **only on the shop's own device or
the shop's own speech server**, and you can delete it at any time.

## 6. Learning data

To get better at understanding your shop, Opeska keeps the sentences it heard and the corrections you
made **on your phone**. This learning data is only exported if the shopkeeper chooses to export it.

## 7. Camera and barcodes

The camera is used **only for scanning barcodes**. When a barcode is scanned, its number may be looked
up on [Open Food Facts](https://world.openfoodfacts.org) (openfoodfacts.org) to fill in the product
name. Only the barcode number is sent for this lookup; camera images are not sent. Open Food Facts
has its own [privacy policy](https://world.openfoodfacts.org/privacy).

## 8. Sending bills to customers

You can send a bill to a customer by **SMS or WhatsApp** in two ways:

- **From Opeska (when signed in).** When you press "Send bill", or for customers you have switched on
  "Send every bill by itself", the app sends the customer's phone number, the shop name, the items and
  the amounts to Opeska's message server (run on Cloudflare). It passes them to **MSG91** (SMS) and to
  **WhatsApp Business** (Meta), which deliver the message under their own policies. The server does not
  store the bill or the phone number. It keeps scrambled codes (hashes) of numbers and bills and daily
  counts, to avoid sending a bill twice and to limit misuse.
- **From your own phone.** Opeska opens your phone's own SMS or WhatsApp app with the bill text ready,
  and nothing is sent until you send it from that app.

Turn on automatic bills only for customers who have agreed to receive them.

## 9. What we do not do

- No advertising.
- No selling or renting of your data.
- No analytics or tracking tools.

## 10. Permissions the app asks for

| Permission | Why |
| --- | --- |
| Microphone (`RECORD_AUDIO`) | Voice billing while the app is open |
| Camera (`CAMERA`) | Scanning product barcodes |
| Internet | Optional sign-in and cloud backup, sending bills, speech recognition, barcode lookups, optional shop speech server |

You can refuse or withdraw the microphone and camera permissions in Android Settings; the rest of the
app keeps working (you can type bills instead).

## 11. Customers' information

Shopkeepers enter their customers' names, phone numbers and khata balances into Opeska. This
information is kept on the shopkeeper's phone and, if the shopkeeper signs in, in the shopkeeper's
private cloud backup (see sections 1 and 1a). Shopkeepers are responsible for using
their customers' information fairly and with their customers' knowledge.

## 12. Children

[Confirm: Opeska is a tool for shopkeepers and is not directed at children.]

## 13. Changes to this policy

If this policy changes, we will update the "Last updated" date above and publish the new version at
[privacy policy URL].

## 14. Contact

Questions or requests about privacy: **[contact email]**
