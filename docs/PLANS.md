# Setting up plans, payments and App Check

The code is ready and **switched off**: until `PLANS = "on"` in `server/wrangler.toml`, everything in
the app is open to everyone. Keep it off for the pilot shops.

## What a shop gets

| | Free trial | Free | Pro |
|---|---|---|---|
| For | the first 3 days after signing in | after that, for ever | while it is paid |
| Voice bills | no limit | 10 a day | no limit |
| Typing, scanning, khata, backup | no limit | no limit | no limit |

- The trial starts by itself, needs no card, and charges nothing. It can't be repeated by the same login.
- A bill that is already being spoken is always finished, whatever the plan.
- **Messages** (bills by SMS and WhatsApp) are bought in packs, because each one costs you money. With
  plans on, a shop without a pack sends bills from its own phone as before.
- **Business** (staff phones, GST invoices, reports), planned at **₹500 a month** or **₹5,400 a year**, is not sold yet: those
  features come in Phase 6.

Change the Free limit with `FREE_VOICE_BILLS` in `server/wrangler.toml`.

## 1. Before anything else

Finish [MESSAGES.md](MESSAGES.md) sections 1 (login) and 4 (server). For **Google sign-in** in the
Android app, also turn on **Google** in Firebase → Authentication → Sign-in method, and only then
download `google-services.json` (again).

## 2. Google Play

Where the money goes, your bank account and the rules in India: [LAUNCH_INDIA.md](LAUNCH_INDIA.md).

You need a Play Console account (US$25, once) with a **payments profile**, and the app uploaded to
**Internal testing** at least once; products can't be made or bought before that.

1. **Monetise → Subscriptions → Create**: product id `opeska_pro`. Add two base plans that renew by
   themselves: `monthly` (**₹299**) and `yearly` (**₹3,229**, 12 months less 10%). Activate both. Opening offers
   and discounts are added here too; the app shows them by itself.
2. **Monetise → One-time products → Create**: product id `messages_500`, 500 messages.
   **Work out the price first.** Take your real price per SMS and per WhatsApp message with GST, times
   500, and remember that Google keeps a share. The ₹99 planned earlier may be **below your cost**.
3. **Settings → License testing**: add your own Google account, so your test purchases are free.

Ids can't be changed later. If you choose other ids, put them in `server/wrangler.toml`
(`PRO_PRODUCT`, `MESSAGE_PACKS`).

## 3. Let the server check payments

1. In [Google Cloud console](https://console.cloud.google.com), in the Firebase project: turn on the
   **Google Play Android Developer API**, then make a **service account** and a **JSON key** for it.
2. In Play Console → **Users and permissions**, invite the service account's email address with only
   *View financial data* and *Manage orders and subscriptions*, for this app only.
3. Give the key to the server. It asks for the value: paste the whole JSON file. Then delete the file.

   ```powershell
   cd server; npx wrangler secret put PLAY_SERVICE_ACCOUNT
   ```

4. Set `PLANS = "on"` in `server/wrangler.toml` and publish:

   ```powershell
   cd server; npx wrangler deploy
   ```

`/health` on the server's address now says `"plans": true, "payments": true`. Buy Pro once with the
test account and check that the app shows it.

## 4. App Check (only the real app can get in)

1. Firebase console → **App Check** → register the Android app with **Play Integrity** (it needs the
   SHA-256 of the Play App Signing key) and the web app with **reCAPTCHA Enterprise**.
2. In `.env`: `VITE_APP_CHECK=on` and `VITE_RECAPTCHA_KEY=` the site key. Build the app again.
3. Watch App Check → **Metrics** for some days. When nearly all requests are *verified*, press
   **Enforce** for Cloud Firestore, then put the **project number** in `APP_CHECK_PROJECT_NUMBER` in
   `server/wrangler.toml` and deploy.

Do it in this order. Enforcing first locks out everyone who has an older version of the app. An app
that didn't come from the Play Store (a debug build) doesn't pass Play Integrity.

## 5. So that nobody can run up your costs

- Google Cloud → **Billing → Budgets & alerts**: a small monthly budget with emails at 50, 90 and 100%.
  It warns you; it doesn't stop the spending.
- Firebase → Authentication → Settings → **SMS region policy**: only India.
- MSG91 and Meta: keep a small prepaid balance or set a spending limit.
- Already in the server: 60 requests a minute for a shop, 300 messages a day for a shop, 6 for a
  customer, 2,000 in total, 50 purchase checks a day.

## Before every release: security check

- [ ] `npm audit` in the main folder and in `server/`
- [ ] No keys in git: only `.env.example` is committed, and server keys are `wrangler` secrets
- [ ] `firestore.rules` in the console is the same as in the repository
- [ ] A purchase from one account can't be used in another (covered by `server/src/plans.test.ts`)
- [ ] App Check is enforced
- [ ] Deleting an account removes `shops/{uid}` in Firestore and the user in Authentication

## Good to know

- After a refund, Pro ends at the next daily check. Messages from a refunded pack are not taken back.
- If Google Play can't be reached, a paying shop keeps Pro for one more day (3 days when the phone
  itself has no internet).
