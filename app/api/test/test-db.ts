// Which database the e2e tests use (GM-28b). Dev data now holds the whole DAAD import, while the
// e2e tests expect exactly the 5 hand-entered programs, so they run on a separate database: the
// dev database name plus "_test", on the same server. Pure function, shared by the jest setup
// file and `npm run test:db:setup`.
export function testDatabaseUrl(devUrl: string): string {
  const url = new URL(devUrl);
  const name = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!name) throw new Error('DATABASE_URL has no database name');
  url.pathname = `/${name.endsWith('_test') ? name : `${name}_test`}`;
  return url.toString();
}

export function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
}
