import { describe, expect, it } from 'vitest';
import { programStage, toCsv, type ProgramRow } from './program-status.js';

const row: ProgramRow = {
  programId: 'id',
  daadRef: '8977',
  name: 'AI',
  university: 'OTH',
  officialUrl: 'https://oth.example/ai',
  websitePageId: 'p1',
  websiteStatus: 'fetched',
  websiteFailure: null,
  websiteDetail: null,
  pagesWithText: 12,
  pagesFailed: 1,
  currentRun: null,
  succeededOlder: false,
};

describe('programStage', () => {
  it('walks the steps in order: website, drop, fetch, extraction', () => {
    expect(programStage({ ...row, officialUrl: null }, false).stage).toBe(
      'no_website',
    );
    expect(programStage(row, true).stage).toBe('drop_waiting');
    expect(
      programStage({ ...row, websiteStatus: null, pagesWithText: 0 }, false)
        .stage,
    ).toBe('not_fetched');
    expect(programStage(row, false).stage).toBe('ready');
    expect(programStage({ ...row, succeededOlder: true }, false).stage).toBe(
      'extracted_old_prompt',
    );
    expect(
      programStage(
        { ...row, currentRun: { status: 'failed', error: 'high demand' } },
        false,
      ),
    ).toMatchObject({ stage: 'extract_failed', reason: 'high demand' });
    expect(
      programStage(
        { ...row, currentRun: { status: 'succeeded', error: null } },
        false,
      ).stage,
    ).toBe('extracted');
  });

  it('a failed website says why and what to do', () => {
    const s = programStage(
      {
        ...row,
        websiteStatus: 'failed',
        websiteFailure: 'needs_browser',
        websiteDetail: 'only 40 characters',
        pagesWithText: 0,
      },
      false,
    );
    expect(s.stage).toBe('website_failed');
    expect(s.reason).toBe('needs_browser: only 40 characters');
    expect(s.nextAction).toMatch(/pages:fetch -- --browser/);
  });

  it('a failed website that was dropped by hand counts as ready', () => {
    expect(
      programStage(
        { ...row, websiteStatus: 'failed', websiteFailure: 'blocked' },
        false,
      ).stage,
    ).toBe('ready');
  });
});

describe('toCsv', () => {
  it('quotes commas, quotes and line breaks, and leaves null empty', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          ['x, y', 'say "hi"'],
          [null, 3],
        ],
      ),
    ).toBe('a,b\r\n"x, y","say ""hi"""\r\n,3\r\n');
  });
});
