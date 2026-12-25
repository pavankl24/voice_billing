# Privacy Policy

Last updated: 25 December 2026

Opeska is a billing and khata (credit) app for shopkeepers, made by [developer name]. This policy explains what information the
app handles, where it is kept, and the choices you have. In short: **your shop's data is kept on your
phone and, if you sign in, backed up to your own private online account that only you can open**. We
do not show ads, we do not sell data, and the app has no analytics or tracking tools.

## 1. Information stored on your phone

When you use Opeska, the following is saved **on your phone** (in the app's storage, IndexedDB):

- bills, items and prices;
- your customers' names and phone numbers, as you enter them;
- khata (credit) balances.

Without sign-in (or with cloud backup turned off) this data is not sent anywhere unless you send it
yourself, for example a bill to a customer. It is also left out of Android's automatic Google backup. If you uninstall
the app or clear its data, it is deleted from the phone.

## 2. Cloud backup (when signed in)

When you sign in, Opeska backs up the data listed above (bills, items and prices, customers' names and
phone numbers, khata balances) and the shop settings (shop name, UPI ID) to **Google Cloud Firestore**,
a Firebase database service, so that it is not lost with the phone and comes back when you sign in on
another phone. Your owner PIN, voice recordings, voiceprints and learning data are **not** backed up.

- The backup is stored under your own account. Security rules allow **only you, signed in**, to read
  or change it; other Opeska users cannot see it.
- Data is encrypted in transit (HTTPS) and at rest by Google Cloud.
- You can turn cloud backup off at any time in Settings → Account → Cloud backup. To delete the backup,
  delete your account (section 3).

## 3. Optional sign-in

You can use Opeska without signing in. If you choose to sign in, sign-in is handled by **Firebase
Authentication**, a Google service, using either:

- your **Google account**, or
- your **phone number**, verified with a one-time code (OTP) sent by SMS.

Firebase processes the sign-in details (for example your Google account identity or your phone
number) to sign you in. Google's handling of this data is described in the
[Firebase privacy information](https://firebase.google.com/support/privacy) and the
[Google Privacy Policy](https://policies.google.com/privacy).

To delete your account and its online backup: Settings → Account → **Delete my account and online
backup**, or follow the steps on the [account deletion page](/delete-account.html). It is deleted at once. We keep only the date
your free trial began, under a code without your name or number, so a trial can't be used twice.

## 4. Plans and payments

If you buy Opeska Pro or a message pack, **Google Play** takes the payment; we never see your card or
bank details. Our server (run on Cloudflare) asks Google Play whether the purchase is valid and keeps
the purchase code, the plan's end date and the number of messages left, under your account.

To keep fake copies of the app out, Firebase App Check may ask Google Play (or, on the website,
Google reCAPTCHA) whether the app is genuine.

## 5. Microphone and voice billing

Opeska uses the microphone **only for voice billing, and only while the app is open** and you are
using it. While it listens it hears everything said near the phone. Talk that isn't about a bill is
**dropped at once**: it is not shown, saved or used for learning. You can stop listening at any time with the
microphone button.

- **Speech recognition on the phone.** Your speech is turned into text by your phone's speech
  recogniser. On Android this is normally Google's speech service, and its handling of audio is
  governed by the [Google Privacy Policy](https://policies.google.com/privacy), not by Opeska.
- **Optional Opeska speech server.** A shop can choose to run Opeska's own speech server on the shop's
  own computer. In that case the audio is sent to that computer, processed in memory and **not
  stored**.

## 6. Optional "Save voice clips" (off by default)

If you turn on **Save voice clips** (also shown as **Keep my recordings to train Opeska** when you add
an item), the app keeps short recordings of item names you say and, with the Opeska speech server, of
items you say while billing, together with their text, **on your phone**. They stay there until you, the shopkeeper, choose to export them (for example, to
help improve Kannada speech recognition). Nothing is exported automatically. You can turn the
setting off at any time.

## 7. Optional shopkeeper voice set-up (voiceprint)

If you set up your voice, Opeska creates a **voiceprint**: a set of numbers calculated from the
shopkeeper's voice. It is **not an audio recording**. It is used so that the app listens to the
shopkeeper and ignores customers' voices. The voiceprint is stored **only on the shop's own device or
the shop's own speech server**, and you can delete it at any time.

## 8. Learning data

To get better at understanding your shop, Opeska keeps the billing sentences it heard and the
corrections you made **on your phone**. Other talk is not kept. This learning data is only exported if the shopkeeper chooses to export it.

## 9. Camera and barcodes

The camera is used **only for scanning barcodes**. When a barcode is scanned, its number may be looked
up on [Open Food Facts](https://world.openfoodfacts.org) (openfoodfacts.org) to fill in the product
name. Only the barcode number is sent for this lookup; camera images are not sent. Open Food Facts
has its own [privacy policy](https://world.openfoodfacts.org/privacy).

## 10. Sending bills to customers

You can send a bill to a customer by **SMS or WhatsApp** in three ways:

- **From Opeska (when signed in).** When you press "Send bill", or for customers you have switched on
  "Send every bill by itself", the app sends the customer's phone number, the shop name, the items and
  the amounts to Opeska's message server (run on Cloudflare). It passes them to **MSG91** (SMS) and to
  **WhatsApp Business** (Meta), which deliver the message under their own policies. The server does not
  store the bill or the phone number. It keeps scrambled codes (hashes) of numbers and bills and daily
  counts, to avoid sending a bill twice and to limit misuse.
- **By SMS from your own SIM.** If you allow it, Opeska sends the bill as an SMS from your phone's SIM when you
  save it. The message goes through your mobile network like any other SMS. You can turn this off in Settings.
- **From your own phone's apps.** Opeska opens your phone's own SMS or WhatsApp app with the bill text ready,
  and nothing is sent until you send it from that app.

Turn on automatic bills only for customers who have agreed to receive them.

## 11. Reporting a problem

If something goes wrong, the app keeps a short technical note of it **on your phone** (the last 20).
It goes to us only if you choose Settings → **Report a problem** and send it from your own email or
messaging app. The report has what you typed, the app version, the phone and browser type, and the
technical notes. You can read all of it before sending. Phone numbers, email addresses and UPI IDs are
removed from the technical notes.

## 12. What we do not do

- No advertising.
- No selling or renting of your data.
- No analytics or tracking tools.

## 13. Permissions the app asks for

| Permission | Why |
| --- | --- |
| Microphone (`RECORD_AUDIO`) | Voice billing while the app is open |
| Camera (`CAMERA`) | Scanning product barcodes |
| Internet | Optional sign-in and cloud backup, sending bills, speech recognition, barcode lookups, optional shop speech server |

You can refuse or withdraw the microphone and camera permissions in Android Settings; the rest of the
app keeps working (you can type bills instead).

## 14. Customers' information

Shopkeepers enter their customers' names, phone numbers and khata balances into Opeska. This
information is kept on the shopkeeper's phone and, if the shopkeeper signs in, in the shopkeeper's
private cloud backup (see sections 1 and 2). Shopkeepers are responsible for using
their customers' information fairly and with their customers' knowledge.

## 15. Your rights

You can see and correct your data in the app, export it, turn off the backup, or delete it all (section 3). You
can also write to **[contact email]** to ask what we hold about you, to correct or delete it, to take back a
permission, or to name someone who may act for you. We answer as soon as we can and within 30 days at the
latest. If we don't settle it, you can complain to the Data Protection Board of India.

If data is ever exposed by mistake, we will tell the people affected and the Board without delay.

## 16. Children

Opeska is a tool for shopkeepers. It is not meant for children, and we do not knowingly collect
information from them.

## 17. Changes to this policy

If this policy changes, we will update the "Last updated" date above and publish the new version on
this page.

## 18. Contact

Questions, requests and complaints about privacy: [developer name], **[contact email]**
