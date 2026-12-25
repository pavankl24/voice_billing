# Your money and the rules in India

Read on 25 December 2026. This is research, not legal or tax advice: show it to a chartered accountant (CA)
once before you sell anything. Lines marked **ask the CA** are where the sources disagree.
**Never put a bank account number, PAN or Aadhaar in this repository (it is public) or in a chat.**

## Where the money goes

Two different payments, two different paths:

1. **A shop's customer pays the shop** by UPI code: straight from the customer to the shopkeeper's bank. It
   never touches Opeska or you. RBI's rules are for companies that collect customers' money and then settle it
   to merchants ([RBI, para 4(i)](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896)); Opeska does
   neither. Keep it that way: never collect a shop's money in your own account.
2. **A shop pays you for Opeska Pro**: the shop → Google Play → **your bank account**, once a month, on the
   [15th for the month before](https://support.google.com/paymentscenter/answer/7159355?hl=en) (2 to 3 working days to arrive).

Of ₹299, roughly (our own sums): Google keeps 15% (₹45), a tax deposit of 0.1% goes to the government in your name
(5% if you don't give your PAN), and about **₹254** is left. If you must pay GST, ₹299 already includes it (₹46), and
about ₹210 is left. For India the [15% on subscriptions](https://support.google.com/googleplay/android-developer/answer/112622?hl=en)
seems to stay until 30 September 2027; Google's new fees reach "rest of world" then.

## Adding your bank account (only you can do this)

1. Make a [Play Console](https://play.google.com/console) account: US$25, once, and an identity check. A **personal** account is
   the simple start. An **organisation** account needs a registered business and a D-U-N-S number.
2. Play Console → **Payments profile**: your legal name and address exactly as on your documents. No PO box.
3. In the profile → **How you get paid** → **Add payment method**: your bank account in India, in the same name.
4. In the profile → Settings → **India tax info**: your PAN (and GSTIN if you have one).
5. If you want to sell outside India too, Google sends you to **BillDesk** for a check
   ([details](https://support.google.com/paymentscenter/answer/7421525?hl=en-IN)). As an individual you use your personal
   bank account with PAN and Aadhaar; a sole proprietorship needs a business current account.

Then make the subscriptions as in [PLANS.md](PLANS.md).

## The rules, in the order to do them

| What | Needed? | Cost |
|---|---|---|
| Privacy policy page | **Yes**, Google and Indian law | Written: [privacy-policy.md](privacy-policy.md) |
| Terms of use, refund and complaint details | **Yes** once you sell | Written: [terms.md](terms.md); have a lawyer read both |
| 12 testers for 14 days | **Yes**, for a [new personal Play account](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) | Free |
| PAN | **Yes**, for tax | Free if you have it |
| GST registration | **Ask the CA before the first sale** | Free to register; monthly or quarterly returns |
| Udyam (MSME) registration | Good to have, not required | [Free](https://udyamregistration.gov.in/); other sites that charge are not official |
| Trademark for the name Opeska | Good to have early | About [₹4,500 per class](https://ipindia.gov.in/pages/trade-marks/learn/forms-and-official-fees) for an individual |
| A government licence for a billing app | We found none | |

**GST: why ask.** Google says a developer in India must work out and pay GST on sales in India, and also pay GST
on Google's own fee ("reverse charge"); Google does neither for you
([Google](https://support.google.com/paymentscenter/answer/7421525?hl=en-IN)). Some sources say this forces you to register from the
first rupee, others that small service sellers below ₹20 lakh a year are exempt. Ask exactly this: *"I sell app subscriptions to
Indian shops through Google Play. Do I need GST registration below ₹20 lakh, because of reverse charge on
Google's service fee?"*

**Privacy law (DPDP Act and Rules 2025).** Most duties start on **13 May 2027**: a clear notice of what is collected
and why, consent that is as easy to take back as to give, safe keeping, telling people and the Board about a leak without
delay (a full report within 72 hours), and answering requests within 90 days. An ordinary app doesn't
register anywhere. Penalties can be very large, so keep collecting little. Opeska already keeps bills on the phone, drops side talk,
and has export and account deletion. Still to do before May 2027: a short notice on its own at sign-in.
([Rules explained](https://dpdp-compliance.in/dpdp-rules); the government page could not be opened.)

**Consumer law (E-Commerce Rules 2020)** covers digital products. Show your legal name, address, contact and a named person for
complaints; answer within 48 hours and settle within a month; no ready-ticked boxes; no fee for cancelling
([text](https://taxguru.in/corporate-law/consumer-protection-e-commerce-rules-2020.html)). One line says an "e-commerce entity" must be a
company. **Ask the lawyer** whether that touches a single developer who sells only through Google Play.

**SMS and WhatsApp bills** need DLT registration and WhatsApp Business: see [MESSAGES.md](MESSAGES.md).

## Not settled here

Karnataka shop registration and professional tax for someone working from home, and the smallest amount Google pays out: no official page
could be read. The name "Opeska" has not been searched in the trademark register.
