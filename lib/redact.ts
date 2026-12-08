const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /(?:\+33\s*\(0\)\s*|\+33[\s.\-]*|0)[1-9](?:[\s.\-]?\d{2}){4}/g;

export type Redaction = {
  text: string;
  emails: number;
  phones: number;
};

export function redactContacts(input: string): Redaction {
  let emails = 0;
  let phones = 0;
  const withoutEmails = input.replace(EMAIL, () => {
    emails += 1;
    return "[e-mail masqué]";
  });
  const text = withoutEmails.replace(PHONE, () => {
    phones += 1;
    return "[téléphone masqué]";
  });
  return { text, emails, phones };
}

export function assertPasteable(text: string, label: string): string {
  const trimmed = text.trim();
  if (/^[\w.\- ()]+\.(pdf|png|jpe?g|docx?)$/i.test(trimmed)) {
    throw new Error(
      "Ce champ ressemble à un nom de fichier image ou PDF. Un scan ne se lit pas ici : copie le texte, ou saisis les formations, expériences et compétences à la main.",
    );
  }
  if (trimmed.length < 40) {
    throw new Error(
      `${label} est trop court. Colle le texte du document, pas seulement son nom.`,
    );
  }
  if (trimmed.length > 12_000) {
    throw new Error(`${label} dépasse 12 000 caractères. Garde la partie utile.`);
  }
  return trimmed;
}
