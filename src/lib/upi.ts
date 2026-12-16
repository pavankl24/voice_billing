import QRCode from "qrcode";

/** Standard UPI payment link: any UPI app (PhonePe, GPay, Paytm, BHIM) can pay it. */
export function upiLink(upiId: string, payee: string, amount: number, note: string) {
  const p = new URLSearchParams({
    pa: upiId,
    pn: payee,
    am: amount.toFixed(2),
    cu: "INR",
    tn: note,
  });
  return `upi://pay?${p.toString()}`;
}

export function upiQr(link: string): Promise<string> {
  return QRCode.toDataURL(link, { margin: 1, width: 480, errorCorrectionLevel: "M" });
}

export function isValidUpiId(id: string) {
  return /^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(id.trim());
}

/** Opens the phone's SMS app with the message ready; the shopkeeper presses send. */
export function smsLink(text: string, phone: string) {
  const digits = phone.replace(/\D/g, "");
  const to = digits.length === 10 ? "+91" + digits : "+" + digits;
  return `sms:${to}?body=${encodeURIComponent(text)}`;
}

export function whatsappLink(text: string, phone?: string) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const to = digits.length === 10 ? "91" + digits : digits;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
