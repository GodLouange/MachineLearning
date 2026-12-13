const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /(?<![\d+])(?:\+33\s*\(0\)\s*|(?:\+33|0033)[\s.\-]*|0)[1-9](?:[\s.\-]?\d{2}){4}(?!\d)/g;

export function redactContacts(text: string): string {
  return text.replace(EMAIL, "[e-mail masqué]").replace(PHONE, "[téléphone masqué]");
}
