import { phoneDigits } from "@/lib/phone";

/**
 * A phone number as WhatsApp's links want it: digits only, with the country's code
 * (`phoneDigits`, the one phone rule). A number with no code is the store's own country's.
 */
export function normalizePhoneForWhatsApp(
  phoneStr: string | null | undefined,
  home?: string | null,
): string {
  return phoneDigits(phoneStr, home);
}

/** A chat with the number on WhatsApp, or null when there is no number to reach. */
export function whatsappChatUrl(
  phone: string | null | undefined,
  home?: string | null,
): string | null {
  const digits = normalizePhoneForWhatsApp(phone, home);
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}

/** The same chat with the message already written. */
export function whatsappMessageUrl(
  phone: string | null | undefined,
  message: string,
  home?: string | null,
): string {
  const chat = whatsappChatUrl(phone, home) ?? "https://wa.me/";
  return `${chat}?text=${encodeURIComponent(message)}`;
}
