// Sending a bill by itself, and the Android OTP login, without the internet or a phone.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { idToken, listeners, native, signIn } = vi.hoisted(() => {
  const listeners: Record<string, (e: any) => void> = {};
  return {
    idToken: vi.fn(async (): Promise<string | null> => "token"),
    listeners,
    native: {
      removeAllListeners: vi.fn(async () => {}),
      addListener: vi.fn(async (name: string, f: (e: any) => void) => void (listeners[name] = f)),
      signInWithPhoneNumber: vi.fn(async (_: unknown) => {}),
    },
    signIn: vi.fn(async (credential: unknown) => credential),
  };
});
vi.mock("./auth", () => ({ idToken }));
vi.mock("./appCheck", () => ({ appCheckToken: async () => undefined }));
vi.mock("@capacitor-firebase/authentication", () => ({ FirebaseAuthentication: native }));
vi.mock("firebase/auth", () => ({ PhoneAuthProvider: { credential: (id: string, code: string) => ({ id, code }) } }));

import { sendNativeOtp, signInError } from "./nativeOtp";
import { indianMobile } from "./phone";
import { billMessage, channelsOf, resultText, sendBill, sendsItself, stillToSend } from "./sendBill";
import type { State } from "./store";
import type { Bill, Customer } from "./types";

const state = {
  settings: { shopName: "Sri Lakshmi Stores", sendSms: true, sendWhatsapp: true },
  products: [{ id: "p1", name: "Sugar", kn: "ಸಕ್ಕರೆ", unit: "kg", price: 45 }],
  customers: [],
  bills: [],
} as unknown as State;
const bill = { id: "bill1234", total: 90, lines: [{ productId: "p1", qty: 2, unit: "kg", amount: 90 }], payments: { cash: 50, upi: 0, credit: 40 } } as unknown as Bill;
const ravi = { id: "c1", name: "Ravi", phone: "9876543210", autoBill: true } as Customer;

describe("automatic bills", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("gives the server what the approved message needs", () => {
    const m = billMessage(bill, state, "98765 43210", ["sms"]);
    expect(m).toMatchObject({ billId: "bill1234", to: "+919876543210", shop: "Sri Lakshmi Stores", total: 90, paid: 50, channels: ["sms"] });
    expect(m.items).toContain("Sugar");
  });
  it("goes by itself only to customers who agreed, never for practice bills", () => {
    expect(sendsItself(bill, ravi)).toBe(true);
    expect(sendsItself(bill, { ...ravi, autoBill: undefined })).toBe(false);
    expect(sendsItself(bill, { ...ravi, phone: "" })).toBe(false);
    expect(sendsItself({ ...bill, practice: true }, ravi)).toBe(false);
    expect(sendsItself(bill, undefined)).toBe(false);
  });
  it("sends with the shopkeeper's login and reads the answer", async () => {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ results: { sms: "sent", whatsapp: "off" } }));
    vi.stubGlobal("fetch", fetcher);
    expect(await sendBill(bill, state, "9876543210")).toEqual({ sms: "sent", whatsapp: "off" });
    expect((fetcher.mock.calls[0][1].headers as Record<string, string>).authorization).toBe("Bearer token");
  });
  it("says why when it can't send", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("offline"); });
    await expect(sendBill(bill, state, "9876543210")).rejects.toThrow("Check the internet");
    vi.stubGlobal("fetch", async () => Response.json({ error: "The shop needs a name" }, { status: 400 }));
    await expect(sendBill(bill, state, "9876543210")).rejects.toThrow("The shop needs a name");
    idToken.mockResolvedValueOnce(null);
    await expect(sendBill(bill, state, "9876543210")).rejects.toThrow("Sign in");
  });
  it("tries again only what certainly didn't go", () => {
    const both = channelsOf(state);
    expect(both).toEqual(["sms", "whatsapp"]);
    expect(stillToSend(both, {})).toEqual(both);
    expect(stillToSend(both, { sms: "sent", whatsapp: "failed" })).toEqual(["whatsapp"]);
    expect(stillToSend(both, { sms: "unknown", whatsapp: "duplicate" })).toEqual([]);
  });
  it("tells the shopkeeper in plain words", () => {
    expect(resultText({ sms: "sent", whatsapp: "off" })).toEqual({ ok: true, text: "SMS sent" });
    expect(resultText({ sms: "sent", whatsapp: "failed" })).toEqual({ ok: false, text: "SMS sent, WhatsApp not sent" });
    expect(resultText({ sms: "off", whatsapp: "off" }).ok).toBe(false);
  });
});

describe("mobile numbers", () => {
  it.each(["9876543210", "098765 43210", "+91 98765-43210", "919876543210"])("%s", (n) => expect(indianMobile(n)).toBe("+919876543210"));
  it.each(["", "12345", "1234567890", "98765432101234"])("not a mobile: %s", (n) => expect(indianMobile(n)).toBeNull());
});

describe("OTP login in the Android app", () => {
  beforeEach(() => vi.clearAllMocks());
  it("signs in with the typed code", async () => {
    const otp = sendNativeOtp("+919876543210", signIn);
    await vi.waitFor(() => expect(native.signInWithPhoneNumber).toHaveBeenCalled());
    listeners.phoneCodeSent({ verificationId: "v1" });
    await (await otp).confirm("123456");
    expect(signIn).toHaveBeenCalledWith({ id: "v1", code: "123456" });
  });
  it("signs in by itself when the phone reads the SMS", async () => {
    const otp = sendNativeOtp("+919876543210", signIn);
    await vi.waitFor(() => expect(native.signInWithPhoneNumber).toHaveBeenCalled());
    listeners.phoneCodeSent({ verificationId: "v1" });
    await otp;
    listeners.phoneVerificationCompleted({ verificationCode: "654321" });
    expect(signIn).toHaveBeenCalledWith({ id: "v1", code: "654321" });
  });
  it("reports a failure, and never hangs when no OTP was sent", async () => {
    const failed = expect(sendNativeOtp("+919876543210", signIn)).rejects.toThrow("bad");
    await vi.waitFor(() => expect(native.signInWithPhoneNumber).toHaveBeenCalled());
    listeners.phoneVerificationFailed({ message: "bad", code: "auth/too-many-requests" });
    await failed;
    vi.clearAllMocks();
    const none = expect(sendNativeOtp("+919876543210", signIn)).rejects.toThrow("No OTP was sent");
    await vi.waitFor(() => expect(native.signInWithPhoneNumber).toHaveBeenCalled());
    listeners.phoneVerificationCompleted({});
    await none;
  });
  it("explains errors in plain words", () => {
    expect(signInError({ code: "auth/invalid-verification-code" })).toContain("not right");
    expect(signInError(new Error("No credentials available"))).toContain("No Google account");
    expect(signInError({ code: "auth/popup-closed-by-user" })).toBe("Sign-in was closed.");
    expect(signInError({ code: "auth/billing-not-enabled" })).toContain("isn't set up");
    expect(signInError(new Error("API key not valid. Please pass a valid API key."))).toContain("isn't set up");
    expect(signInError(new Error("something else"))).toBe("something else");
  });
});
