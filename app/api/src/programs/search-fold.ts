import { Prisma } from '../generated/prisma/client';

// GM-69: search that finds German names however they are typed. "munchen", "muenchen" and
// "MÜNCHEN" all find "München"; "strasse" finds "Straße". Both sides (what is typed and what is
// stored) are folded the SAME way, then compared with "contains". Plain code, no AI.
//
// The steps, in this order:
//   1. lowercase
//   2. ß -> ss
//   3. ae -> a, oe -> o, ue -> u   (the German way to type ä, ö, ü without the keys)
//   4. accented letters -> plain   (ä -> a, é -> e ...)
// Step 3 also folds "ae" in words like "Aerospace" to "arospace": harmless, because the search
// text is folded the same way, so "aerospace" still finds it.
//
// The SQL below is BUILT from these same constants, so the two can never drift apart.

const PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['ß', 'ss'],
  ['ae', 'a'],
  ['oe', 'o'],
  ['ue', 'u'],
];
const ACCENTED = 'àáâãäåèéêëìíîïòóôõöùúûüýÿçñ';
const PLAIN = 'aaaaaaeeeeiiiiooooouuuuyycn';

export function foldForSearch(text: string): string {
  let out = text.toLowerCase();
  for (const [from, to] of PAIRS) out = out.split(from).join(to);
  let plain = '';
  for (const ch of out) {
    const i = ACCENTED.indexOf(ch);
    plain += i === -1 ? ch : PLAIN[i];
  }
  return plain;
}

// The same steps as SQL, around a column, e.g. foldSql('p.name').
export function foldSql(column: string): Prisma.Sql {
  let sql = Prisma.sql`lower(${Prisma.raw(column)})`;
  for (const [from, to] of PAIRS)
    sql = Prisma.sql`replace(${sql}, ${from}, ${to})`;
  return Prisma.sql`translate(${sql}, ${ACCENTED}, ${PLAIN})`;
}

// A LIKE pattern that matches the folded text anywhere. %, _ and \ typed by the student are
// taken literally (Postgres' default LIKE escape is the backslash).
export function containsPattern(text: string): string {
  return `%${foldForSearch(text.trim()).replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
