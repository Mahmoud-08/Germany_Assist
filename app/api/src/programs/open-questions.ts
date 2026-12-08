// Things we could not settle from the sources about a program's application steps (for example
// "is an essay required?"). They are display-only, so they sit in `Program.extra.openQuestions`
// as a list of sentences. This reads them safely: `extra` is free JSON, so anything that is not a
// list of non-empty strings counts as "no open questions".
export function openQuestionsOf(extra: unknown): string[] {
  if (typeof extra !== 'object' || extra === null) return [];
  const list = (extra as Record<string, unknown>).openQuestions;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (q): q is string => typeof q === 'string' && q.trim() !== '',
  );
}
