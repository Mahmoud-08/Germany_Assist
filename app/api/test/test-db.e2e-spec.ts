import { databaseName, testDatabaseUrl } from './test-db';

// No database needed: this only guards the rule that e2e tests never run on the dev database.
describe('testDatabaseUrl', () => {
  const dev = 'postgresql://user:pw@localhost:15433/germany_assist';

  it('adds _test to the database name and keeps everything else', () => {
    const url = new URL(testDatabaseUrl(dev));
    expect(url.pathname).toBe('/germany_assist_test');
    expect(url.host).toBe('localhost:15433');
    expect(url.username).toBe('user');
    expect(url.password).toBe('pw');
  });

  it('leaves a name that already ends in _test alone', () => {
    expect(databaseName(testDatabaseUrl(`${dev}_test`))).toBe(
      'germany_assist_test',
    );
  });

  it('never returns the dev database', () => {
    expect(testDatabaseUrl(dev)).not.toBe(dev);
  });

  it('refuses a URL with no database name', () => {
    expect(() =>
      testDatabaseUrl('postgresql://user:pw@localhost:15433'),
    ).toThrow('no database name');
  });
});
