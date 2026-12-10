// The program's contact email (GM-65). The DAAD import stores it in the program's `extra` JSON
// (`extra.contactEmail`), read from the "Email" button on the program's DAAD page. `extra` is
// free-form JSON, so it is checked here again: only one plain address is shown, anything else means
// "no email", never a guess.
const PLAIN_ADDRESS = /^[^@\s?,;]+@[^@\s?,;]+\.[a-z]{2,}$/i;

export function contactEmailOf(
  extra: Record<string, unknown> | null,
): string | null {
  const value = extra?.contactEmail;
  return typeof value === 'string' && PLAIN_ADDRESS.test(value) ? value : null;
}
