# Setting up automatic bills (SMS and WhatsApp) and OTP login

The code is ready. These accounts need the owner's identity, documents and payment, so only the owner
can open them. Do them in any order: SMS and WhatsApp work without each other, and until a part is
ready the app keeps opening the phone's own SMS or WhatsApp app.

**Never put a key or token in the app, in `.env`, in git or in a chat.** They go only into the
message server, with the `wrangler secret put` commands below.

## How it works

```
Opeska app ──(shop's login + bill)──▶ message server (server/) ──▶ MSG91 ────▶ customer's SMS
                                       Cloudflare Worker        └─▶ WhatsApp ─▶ customer's WhatsApp
```

The server sends only wording that was approved in advance; the app fills in the blanks. It accepts
only signed-in shopkeepers, never sends the same bill twice to a number, and stops at a daily limit
(300 for a shop, 6 for a customer, 2,000 in total; change them in `server/wrangler.toml`).

## 1. OTP login in the Android app

1. [Firebase console](https://console.firebase.google.com) → your project → **Upgrade** to the
   Blaze (pay as you go) plan. Firebase needs it to send login SMS. Set a budget alert.
2. **Authentication → Sign-in method** → turn on **Phone**. In **Authentication → Settings → SMS
   region policy**, allow only **India**.
3. **Project settings → Your apps → Add app → Android**, package name `in.lekka.app`. It must be the
   same Firebase project as in `.env`.
   For "Continue with Google", also turn on **Google** in **Sign-in method** now, before step 5.
4. Add the **SHA-1 and SHA-256** fingerprints. For the debug build, run this and copy both lines:

   ```powershell
   cd android; .\gradlew.bat signingReport
   ```

   Before the Play Store release, add the upload key's and the Play App Signing key's too.
5. Download **google-services.json** into `android/app/`, then build the app again.
6. To test without paying for an SMS: **Sign-in method → Phone → Phone numbers for testing**.

## 2. SMS (MSG91)

Any company that sends business SMS in India must first register on **DLT**, the telecom operators'
register.

1. Open an account at [msg91.com](https://msg91.com) and add some balance.
2. Register your business on a DLT portal (Jio, Airtel, Vi or BSNL; MSG91's support can guide you).
   You will need business papers such as PAN or GST, and there is a fee.
3. On DLT, register a **sender name** (6 letters, for example `OPESKA`) and this **message**, type
   *Service / transactional*:

   ```
   Bill from {#alphanumeric#}: total Rs {#numeric#}, paid Rs {#numeric#}. Thank you for your visit. - Opeska
   ```

4. In MSG91, add the approved sender and message. Name the blanks exactly `shop`, `total` and `paid`:

   ```
   Bill from ##shop##: total Rs ##total##, paid Rs ##paid##. Thank you for your visit. - Opeska
   ```

An SMS has no list of items, because an approved message allows only a few short blanks. WhatsApp does.
Keep the shop name in English letters: Kannada letters may be refused in this SMS and cost more.

## 3. WhatsApp (Meta)

1. Open a Meta Business account at [business.facebook.com](https://business.facebook.com), then create an
   app of type *Business* at [developers.facebook.com](https://developers.facebook.com) and add **WhatsApp**.
2. Add a **phone number for Opeska** and a payment method. Use a new number, not one that already runs
   the normal WhatsApp app.
3. In **WhatsApp Manager → Message templates**, create `opeska_bill`, category **Utility**, language
   **English** (`en`):

   ```
   Bill from {{1}}

   Items: {{2}}
   Total: Rs {{3}}
   Paid: Rs {{4}}

   Thank you for your visit.
   ```

   Don't add offers or adverts: Meta then counts it as marketing.
4. Create a **permanent token** for a system user with the `whatsapp_business_messaging` permission, and
   note the **Phone number ID** (not the phone number).

WhatsApp allows messages only to people who **agreed** to get them. Ask the customer first. The switch
"Send … every bill by itself" is off for each customer until the shopkeeper turns it on.

## 4. Put the message server online

1. Open a free [Cloudflare](https://dash.cloudflare.com) account.
2. In `server/wrangler.toml`, set `FIREBASE_PROJECT_ID` (the same as in `.env`).
3. Run these one at a time. Each `secret put` asks for its value; paste it there.

   ```powershell
   cd server; npm install
   ```
   ```powershell
   npx wrangler login
   ```
   ```powershell
   npx wrangler deploy
   ```
   ```powershell
   npx wrangler secret put MSG91_AUTHKEY
   ```
   ```powershell
   npx wrangler secret put MSG91_TEMPLATE_ID
   ```
   ```powershell
   npx wrangler secret put WHATSAPP_TOKEN
   ```
   ```powershell
   npx wrangler secret put WHATSAPP_PHONE_ID
   ```

4. Open the address that `deploy` printed with `/health` at the end. It says what is ready.
5. Put that address in the app's `.env` as `VITE_SERVER_URL=https://…` and build the app again.
6. Send one bill to your own number first.

"Sent" in the app means that the SMS or WhatsApp service accepted the bill. It doesn't prove that the
customer's phone received it.

Plans and payments use the same server: [PLANS.md](PLANS.md).

## Not yet confirmed

- MSG91's newer documentation could not be read; its older page calls the message's id `flow_id`,
  others say `template_id`, so the server sends both. Check with the first real SMS.
- Sources disagree on how many blanks DLT approves in one message. If three are refused, drop
  "paid" from the message; the server can keep sending it.
