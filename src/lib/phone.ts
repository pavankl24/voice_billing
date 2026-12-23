/** An Indian mobile number as +91XXXXXXXXXX however it was typed ("098765 43210", "+91 98765…"), or null. */
export function indianMobile(typed: string): string | null {
  let d = typed.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}
