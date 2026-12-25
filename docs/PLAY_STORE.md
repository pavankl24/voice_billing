# Publishing Opeska on Google Play — checklist

Opeska is a React/Vite web app wrapped with **Capacitor 9.2** (`android/`, package `in.lekka.app`, name
"Opeska"). This list is what has to happen before it can go live on Google Play. Rules were checked
against Google's pages in December 2026 (links at each step and in [Sources](#sources)). Re-check them
before you submit, because Google changes these rules often.

Legend: **[Owner]** = only the account owner can do it (identity, payment, keys).
**[Dev]** = code or build work.

---

## 0. Blockers in this app (fix before the first closed test)

1. **Google sign-in: code done, setup left.** The Android app now uses Google's own account sheet
   through `@capacitor-firebase/authentication`. It still needs `google-services.json` and the SHA
   fingerprints ([steps](MESSAGES.md)). Background: the web version calls `signInWithPopup()`.
   Capacitor runs the app in an Android WebView, and Google blocks its OAuth sign-in page in embedded
   WebViews (`Error 403: disallowed_useragent`) ([Google Developers Blog][oauth-webview]). Popups don't
   work in the WebView either. **Fix:** on Android, use a native sign-in plugin such as
   `@capacitor-firebase/authentication` (`signInWithGoogle()`), which uses the native Firebase SDK
   and gives the result to the web Firebase SDK ([plugin docs][cap-fb-auth]). Then add the app's
   **SHA-1/SHA-256 fingerprints** to the Firebase project: the debug key, your upload key, and the
   **Play App Signing key** (shown in Play Console → *Test and release → App integrity*). Check that
   the plugin version supports Capacitor 9 before you install it.
2. **Phone-number OTP: code done, setup left.** The Android app now uses the native plugin
   (`src/lib/nativeOtp.ts`). It still needs `google-services.json`, the SHA fingerprints and the Blaze
   plan ([steps](MESSAGES.md)), then a test on a real phone. Background: the web version uses reCAPTCHA
   (`RecaptchaVerifier` + `signInWithPhoneNumber`). Inside the
   WebView the page origin is `https://localhost`, and invisible reCAPTCHA may fail or show a
   challenge. It may also need `localhost` to stay in Firebase *Authorized domains*. Test it on a
   real phone. The safer fix is the same native plugin (`signInWithPhoneNumber()` there uses the native
   SDK and Play Integrity instead of web reCAPTCHA), which also needs the SHA fingerprints above.
3. **Account deletion: done, page to publish.** Settings → Account → "Delete my account and online
   backup", and the web page `public/delete-account.html` (fill in the contact email; its address goes
   in the Data safety form). Google Play requires apps that let users create accounts to offer (a)
   a way **inside the app** to request deletion of the account and its data, and (b) a **web page**
   where people can request deletion even after uninstalling ([Play account deletion][acct-del]).
4. **Privacy policy URL.** Play needs a public privacy-policy URL in the listing, and it should also be
   linked inside the app (Settings). Draft: [`docs/privacy-policy.md`](privacy-policy.md). Host it on
   the existing Cloudflare site, for example `/privacy`.
5. **Speech recognition in the WebView.** Chrome's `webkitSpeechRecognition` is not available in an
   Android WebView. The code has `src/lib/nativeSpeech.ts` for this. Before submitting, check on a
   real device that voice billing works in the release build and that the microphone permission prompt
   appears.

---

## 1. Developer account [Owner]

- [ ] Create a Google Play developer account at <https://play.google.com/console/signup>. The owner
      must do this; nobody else should create it. A **personal** account needs your legal name,
      address and contact email. There is a **one-time US$25 registration fee**. Google may ask for a
      government ID and a card in your legal name, and verification takes about 3 business days
      ([Play Console: register][register]).
- [ ] Personal account owners also have to verify that they have an Android device, using the Play
      Console mobile app ([register][register]).
- [ ] Choose **personal** or **organisation**. An organisation account needs a D-U-N-S number but
      **does not** have the closed-testing requirement in step 6.
- Android developer verification (identity checks for apps installed from outside Play too) starts
  on 30 Sep 2026 in a few countries and expands worldwide in 2027. Apps on Play are registered through
  Play Console automatically ([Android developer verification][dev-verif]). If you also hand out the
  APK directly, register the package `in.lekka.app` there too.

## 2. App signing [Owner keeps the key]

Play uses **Play App Signing**: Google keeps the key that signs the app users download, and you sign
your uploads with an **upload key** that only you keep.

- [ ] Generate the upload key once, on your own PC. It goes to `opeska-keys` in your user folder, and
      release builds are then signed by themselves:

  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts\make-upload-key.ps1
  ```

- [ ] Back up the `opeska-keys` folder (password manager plus an offline copy). Never commit them. If you lose the upload key you can ask Google to reset it, but you
      can't upload updates until that's done.
- [ ] On the first upload, accept Play App Signing (Google generates the app signing key).
- [ ] Copy both SHA-1/SHA-256 fingerprints (upload key and app signing key) into Firebase (blocker 1).

## 3. Build a release AAB [Dev]

Play only accepts Android App Bundles (`.aab`) for new apps.

```powershell
npm run build                 # Vite → dist/
npx cap sync android          # copy dist/ + plugins into android/

cd android; .\gradlew.bat bundleRelease
# → android\app\build\outputs\bundle\release\app-release.aab
```

- [ ] Raise the version for **every** upload: `npm version patch --no-git-tag-version` (1.0.0 → 1.0.1).
      `versionCode` and `versionName` both come from `package.json`.
- [ ] Before uploading, install a release build on a real phone and test it: voice billing, camera
      scan, sign-in, SMS/WhatsApp share, and keeping data after an update.
- [ ] **Target SDK:** since **31 Aug 2026**, new apps and updates must target **Android 16 (API 36)**
      or higher ([target API][target-api]). `android/variables.gradle` currently has
      `targetSdkVersion = 37` and `minSdkVersion = 26`, which is OK.
- [ ] **16 KB memory pages:** apps targeting Android 15+ must support 16 KB page sizes. This only
      matters if a plugin adds native `.so` libraries. Check with the APK Analyzer in Android Studio
      ([16 KB page sizes][page-size]).
- [ ] The launcher icons are ready in `android/app/src/main/res/mipmap-*`: an adaptive icon with a
      dark `#0B1220` background, the blue ಲೆ disc as the foreground, and a monochrome layer for
      Android 13+ themed icons. To regenerate them, run `python assets/make_icons.py`.

## 4. Store listing [Owner + Dev]

Assets ([Play listing assets][assets]):

| Asset | Requirement | Status |
| --- | --- | --- |
| App icon | 512×512, 32-bit PNG with alpha, ≤1 MB | `assets/play-store-icon-512.png` (done) |
| Feature graphic | 1024×500, JPEG or 24-bit PNG (no alpha) | `assets/play-feature-graphic-1024x500.png` (draft; ask a Kannada speaker to check the tagline) |
| Phone screenshots | 2–8, each side 320–3840 px, 9:16; **at least 4 at ≥1080×1920** to be eligible for recommendations | **To do** |
| Privacy policy URL | public page | Page made at `/privacy.html` from `docs/privacy-policy.md`; set `VITE_SUPPORT_EMAIL` and `VITE_DEVELOPER_NAME`, then publish the website |
| Contact email | shown publicly | **To do** |

Suggested screenshots (portrait, 1080×1920 or larger, from a real phone or an emulator, in Kannada UI
if possible): (1) speaking a bill, with the mic on and items filling in; (2) the finished bill with
the total and the SMS/WhatsApp buttons; (3) a customer's khata (credit) page; (4) barcode scan; (5)
today's sales summary; (6) the item/price list. Use made-up customer names and numbers, not real ones.

**Category:** Business. **Tags:** billing, point of sale, ledger.

### English

- **App name (≤30):** `Opeska - Kannada Voice Billing`
- **Short description (≤80):** `Speak in Kannada, get the bill. Voice billing and khata for kirana shops.`
- **Full description:**

  > Opeska is a billing app for kirana and small shops in Karnataka. Just say the items in
  > Kannada, like "ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ, ಒಂದು ಲೀಟರ್ ಹಾಲು", and Opeska writes the bill for you.
  >
  > • Voice billing in Kannada. Speak naturally and the items, quantities and prices are added.
  > • Khata (credit) book. Keep track of what each customer owes, and send them a reminder.
  > • Send bills by SMS or WhatsApp straight from your phone.
  > • Barcode scanning with the camera to add packaged products quickly.
  > • Learns your shop. Your corrections help Opeska understand your items and your way of speaking.
  > • Works without signing in. Your bills, customers and khata stay on your phone.
  > • No ads. We don't sell your data and there are no trackers.
  >
  > Optional: shops can run Opeska's own speech server on their own computer, and set up the
  > shopkeeper's voice so that customers' voices are ignored.

### ಕನ್ನಡ (Kannada) — have a native speaker review before publishing

- **ಹೆಸರು (≤30):** `ಒಪೆಸ್ಕಾ - ಕನ್ನಡ ಧ್ವನಿ ಬಿಲ್ಲಿಂಗ್`
- **ಚಿಕ್ಕ ವಿವರಣೆ (≤80):** `ಕನ್ನಡದಲ್ಲಿ ಮಾತಾಡಿ, ಬಿಲ್ ರೆಡಿ. ಕಿರಾಣಿ ಅಂಗಡಿಗೆ ಧ್ವನಿ ಬಿಲ್ಲಿಂಗ್ ಮತ್ತು ಖಾತೆ ಲೆಕ್ಕ.`
- **ಪೂರ್ಣ ವಿವರಣೆ:**

  > ಒಪೆಸ್ಕಾ – ಕರ್ನಾಟಕದ ಕಿರಾಣಿ ಮತ್ತು ಸಣ್ಣ ಅಂಗಡಿಗಳಿಗಾಗಿ ಬಿಲ್ಲಿಂಗ್ ಆ್ಯಪ್. "ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ, ಒಂದು ಲೀಟರ್
  > ಹಾಲು" ಅಂತ ಕನ್ನಡದಲ್ಲಿ ಹೇಳಿ, ಒಪೆಸ್ಕಾ ನಿಮ್ಮ ಬಿಲ್ ಬರೆಯುತ್ತೆ.
  >
  > • ಕನ್ನಡದಲ್ಲಿ ಧ್ವನಿ ಬಿಲ್ಲಿಂಗ್ – ಸಹಜವಾಗಿ ಮಾತಾಡಿ; ಸಾಮಾನು, ಪ್ರಮಾಣ, ಬೆಲೆ ತಾನಾಗಿ ಸೇರುತ್ತವೆ.
  > • ಖಾತೆ ಪುಸ್ತಕ – ಯಾವ ಗಿರಾಕಿ ಎಷ್ಟು ಬಾಕಿ ಕೊಡಬೇಕು ಅಂತ ನೋಡಿ, ನೆನಪಿನ ಸಂದೇಶ ಕಳುಹಿಸಿ.
  > • ಬಿಲ್ ಅನ್ನು ನಿಮ್ಮ ಫೋನಿನಿಂದಲೇ SMS ಅಥವಾ WhatsApp ಮೂಲಕ ಕಳುಹಿಸಿ.
  > • ಕ್ಯಾಮೆರಾದಿಂದ ಬಾರ್‌ಕೋಡ್ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ, ಪ್ಯಾಕೆಟ್ ಸಾಮಾನು ಬೇಗ ಸೇರಿಸಿ.
  > • ನಿಮ್ಮ ಅಂಗಡಿಯನ್ನು ಕಲಿಯುತ್ತೆ – ನೀವು ಮಾಡುವ ತಿದ್ದುಪಡಿಗಳಿಂದ ನಿಮ್ಮ ಮಾತು ಮತ್ತು ಸಾಮಾನುಗಳು ಚೆನ್ನಾಗಿ ಅರ್ಥವಾಗುತ್ತವೆ.
  > • ಲಾಗಿನ್ ಇಲ್ಲದೆಯೂ ಬಳಸಿ – ಬಿಲ್, ಗಿರಾಕಿಗಳು, ಖಾತೆ ಎಲ್ಲಾ ನಿಮ್ಮ ಫೋನಿನಲ್ಲೇ ಇರುತ್ತವೆ.
  > • ಜಾಹೀರಾತು ಇಲ್ಲ, ನಿಮ್ಮ ಮಾಹಿತಿಯನ್ನು ಮಾರುವುದಿಲ್ಲ, ಟ್ರ್ಯಾಕರ್‌ಗಳಿಲ್ಲ.
  >
  > ಐಚ್ಛಿಕ: ಅಂಗಡಿಯ ಸ್ವಂತ ಕಂಪ್ಯೂಟರ್‌ನಲ್ಲಿ ಒಪೆಸ್ಕಾದ ಸ್ಪೀಚ್ ಸರ್ವರ್ ನಡೆಸಬಹುದು; ಅಂಗಡಿಯವರ ಧ್ವನಿಯನ್ನು
  > ನೋಂದಾಯಿಸಿದರೆ ಗಿರಾಕಿಗಳ ಮಾತನ್ನು ಬಿಟ್ಟುಬಿಡುತ್ತೆ.

Add Kannada as a listing language in Play Console (*Grow users → Store presence → Main store listing →
Manage translations*, language **Kannada – kn-IN**).

## 5. App content (Policy → App content) [Owner]

- [ ] **Privacy policy:** URL of the hosted policy.
- [ ] **Ads:** *No, my app does not contain ads.*
- [ ] **App access:** all features work without signing in, so choose *All functionality is available
      without special access*. If you later put features behind sign-in, give reviewers a test
      phone number or account.
- [ ] **Target audience:** 18+ (shopkeepers). This keeps the app out of the Families programme.
- [ ] **Content rating (IARC questionnaire):** category *Utility, Productivity, Communication or
      Other*. Answer "No" to violence, sexual content, gambling, drugs and so on. For "users can
      interact or exchange content": No, because SMS/WhatsApp sharing happens in other apps. Shares
      location: No. You should get the lowest rating (Everyone / 3+).
- [ ] **Data safety:** see section 7.
- [ ] **Financial features declaration:** every app has to fill this in, even with no financial
      features ([financial features][fin-decl]). Opeska sells its own Pro plan and message
      packs only through Google Play Billing. It keeps bills and khata and can make UPI
      payment links/QR codes, but it doesn't move money, lend or process payments. The owner should
      read the options and decide (probably "none of these" / not a financial-services app).
- [ ] Government app: No. News app: No. Health app: No. COVID: No.

## 6. Testing before production [Owner]

- [ ] **Internal testing** first (up to 100 testers, quick to set up) to try the signed AAB from Play.
- [ ] **Closed test, required for new personal accounts:** personal developer accounts created after
      **13 Nov 2023** must run a closed test with **at least 12 testers who stay opted in for at least
      14 days in a row** before they can apply for production access ([testing requirements][testing]).
      Testers who leave and rejoin don't count as continuous. Gather 15 or more shopkeepers, friends or
      family with Android phones (by Google Group or email list), so it still works if a few drop
      out. Collect their feedback, because Google asks about the test when you apply.
- [ ] After 14 days: Dashboard → **Apply for production**, then roll out a staged release (for example
      20%, then 100%).

## 7. Data safety form — suggested answers

Definitions ([Data safety help][data-safety]): **collected** means data sent off the device (by the
app or by any SDK). **Shared** means given to a third party. Data that is processed **only on the
device** does not need to be declared. Data sent to a **service provider** that acts for you, or
shared because of a **specific user action** the user expects (like tapping "Send on WhatsApp"),
is not "sharing". **Ephemeral** means kept in memory only and thrown away after the request.

**Overview answers**

- Does the app collect or share any of the required user data types? **Yes** (because of optional
  Firebase sign-in and speech audio).
- Is all collected data encrypted in transit? **Yes.** Firebase, Google speech and Open Food Facts
  use HTTPS. The Capacitor config blocks mixed content, so a shop speech server must be reached over
  HTTPS/WSS. Confirm that it is.
- Do you provide a way for users to request deletion? **Yes**, in the app and at `/delete-account.html`.

**Data types**

| Data type (Play category) | Where it comes from | Collected? | Shared? | Required / optional | Ephemeral? | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| Personal info → **Phone number** | Phone-OTP sign-in (Firebase Auth) | Yes | No (Firebase = service provider) | Optional | No | Account management |
| Personal info → **Email address**, **Name** | Google sign-in (Firebase Auth) | Yes | No | Optional | No | Account management |
| Personal info → **User IDs** | Firebase user ID | Yes | No | Optional | No | Account management |
| Financial info → **Purchase history** | Pro plan and message packs, checked with Google Play (only once plans are on) | Yes | No | Optional | No | App functionality |
| Audio → **Voice or sound recordings** | Speech sent to the phone's speech recogniser (Google) or the shop's own Opeska speech server | Yes (to be safe) | No | Optional (bills can be typed) | **Yes**, processed in memory | App functionality |
| Device or other IDs / IP address | Firebase Auth collects IP and user agent to prevent abuse ([Firebase disclosure][fb-disclosure]) | Follow Firebase's guidance | No | Optional | No | Fraud prevention, security; Account management |
| Customers' **names and phone numbers**, bills, prices, khata balances | Typed by the shopkeeper; cloud backup when signed in | **Yes** (backup; and with automatic bills the customer's number, shop name, items and amounts go through Opeska's message server) | No (Firebase, Cloudflare, MSG91 and WhatsApp act as service providers; confirm before submitting) | Optional | No | App functionality |
| Saved voice clips + corrected text ("Save voice clips", off by default) | On the device | **No** while on the phone. See the note below about export. | — | Optional | — | — |
| Shopkeeper **voiceprint** (numbers, not audio) | On the device or the shop's own server | **No** (the developer never receives it) | No | Optional | — | — |
| Learning data (sentences heard, corrections) | On the device | **No** unless exported | — | — | — | — |
| Barcode numbers → Open Food Facts lookup | Product barcode number | Not user data. Optionally declare as App activity → *Other actions* if you want to be conservative. | Sent to Open Food Facts | Optional | — | App functionality |

Notes:

- **Exports:** if a shopkeeper exports voice clips or learning data **and sends them to you** to
  improve recognition, then you collect *Audio → Voice or sound recordings* (and maybe *App activity
  → Other user-generated content*). Each export is started by the user, but you should still
  declare it as collected, optional, purpose *App functionality*, and explain it in the app before
  the export.
- The audio row is cautious. If the owner decides that recognition by the Android system service
  isn't collection by Opeska, it can stay declared just for the shop speech server.
- No data is used for advertising, sold, or used for tracking.

## 8. Permissions — justification

The Manifest asks for `INTERNET`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS` and `CAMERA`. None of these
is a restricted permission that needs a separate Play declaration form. However, Play reviewers expect
a clear reason, and the app should ask for each permission only when it is needed, with an
explanation first.

| Permission | Justification (for the listing, the in-app explanation and reviewers) |
| --- | --- |
| `RECORD_AUDIO` | Core feature: the shopkeeper says bill items in Kannada. Used only while the app is open and the mic button is active. Audio goes to the phone's speech recogniser or the shop's own Opeska server, and is not stored unless "Save voice clips" is turned on (kept on the phone). |
| `MODIFY_AUDIO_SETTINGS` | Used with voice input to manage audio routing during recognition. Normal permission, granted automatically. |
| `CAMERA` | Only for scanning product barcodes to add items. Frames are decoded on the phone; only the barcode number is looked up. |
| `INTERNET` | Optional sign-in, speech recognition, barcode lookup, optional shop speech server. |

- [ ] Ask for the microphone permission at the first mic tap (not at app start), with a short Kannada
      and English explanation. Do the same for the camera at the first scan.
- [ ] Don't use foreground or background services for the mic. Listening should stop when the app
      goes to the background.

## 9. Final pre-launch checks

- [ ] Look at the **Pre-launch report** in Play Console (automatic test on real devices) after the
      first closed-test upload.
- [ ] The app works offline for billing. Signing in is optional, and the app doesn't crash without a
      network.
- [ ] Back button behaviour inside the WebView (it should close dialogs and screens, not the app).
- [ ] The splash screen (`res/drawable*/splash.png` is still Capacitor's default) could use the Opeska
      art. This needs the splash-screen plugin or theme change. [Dev]
- [ ] In the privacy policy, fill in the contact email, developer name, account-deletion steps and
      dates, and check the "Children" line.

---

## Sources

- [register]: Play Console — register for a developer account:
  <https://support.google.com/googleplay/android-developer/answer/6112435>
- [testing]: App testing requirements for new personal developer accounts (12 testers, 14 days):
  <https://support.google.com/googleplay/android-developer/answer/14151465>
- [target-api]: Target API level requirements (API 36 from 31 Aug 2026):
  <https://support.google.com/googleplay/android-developer/answer/11926878>
- [data-safety]: Data safety section — definitions and data types:
  <https://support.google.com/googleplay/android-developer/answer/10787469>
- [acct-del]: Account deletion requirements:
  <https://support.google.com/googleplay/android-developer/answer/13327111>
- [assets]: Store listing graphic assets (icon, feature graphic, screenshots):
  <https://support.google.com/googleplay/android-developer/answer/9866151>
- [fin-decl]: Financial features declaration:
  <https://support.google.com/googleplay/android-developer/answer/13849271>
- [fb-disclosure]: Firebase data disclosure for Google Play:
  <https://firebase.google.com/docs/android/play-data-disclosure>
- [oauth-webview]: Google OAuth blocked in embedded WebViews:
  <https://developers.googleblog.com/en/upcoming-security-changes-to-googles-oauth-20-authorization-endpoint-in-embedded-webviews/>
- [cap-fb-auth]: `@capacitor-firebase/authentication`:
  <https://www.npmjs.com/package/@capacitor-firebase/authentication>
- [dev-verif]: Android developer verification: <https://developer.android.com/developer-verification>
- [page-size]: 16 KB page sizes: <https://developer.android.com/guide/practices/page-sizes>

[register]: https://support.google.com/googleplay/android-developer/answer/6112435
[testing]: https://support.google.com/googleplay/android-developer/answer/14151465
[target-api]: https://support.google.com/googleplay/android-developer/answer/11926878
[data-safety]: https://support.google.com/googleplay/android-developer/answer/10787469
[acct-del]: https://support.google.com/googleplay/android-developer/answer/13327111
[assets]: https://support.google.com/googleplay/android-developer/answer/9866151
[fin-decl]: https://support.google.com/googleplay/android-developer/answer/13849271
[fb-disclosure]: https://firebase.google.com/docs/android/play-data-disclosure
[oauth-webview]: https://developers.googleblog.com/en/upcoming-security-changes-to-googles-oauth-20-authorization-endpoint-in-embedded-webviews/
[cap-fb-auth]: https://www.npmjs.com/package/@capacitor-firebase/authentication
[dev-verif]: https://developer.android.com/developer-verification
[page-size]: https://developer.android.com/guide/practices/page-sizes
