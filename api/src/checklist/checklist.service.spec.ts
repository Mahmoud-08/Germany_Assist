import { NotFoundException } from '@nestjs/common';
import { loadContent } from '../content/content.loader';
import { PrismaService } from '../prisma/prisma.service';
import { buildChecklist } from './checklist.engine';
import { ChecklistService } from './checklist.service';
import { BuildChecklistBody } from './dto/build-checklist.body';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

const rowA = {
  id: A,
  name: 'Program A',
  deadlines: [{ applicantGroup: 'non_eu', applicationRoute: 'uni_assist' }],
  requirements: [{ type: 'english_level', status: 'yes' }],
};
const rowB = {
  id: B,
  name: 'Program B',
  deadlines: [{ applicantGroup: 'all', applicationRoute: 'direct' }],
  requirements: [{ type: 'english_level', status: 'no' }],
};

describe('ChecklistService', () => {
  const content = loadContent();
  let rows: unknown[];
  let service: ChecklistService;

  beforeEach(() => {
    rows = [];
    const prisma = {
      program: { findMany: jest.fn(() => Promise.resolve(rows)) },
    } as unknown as PrismaService;
    service = new ChecklistService(prisma, content);
  });

  const body = (programIds: string[], universityKind?: 'public' | 'private') =>
    ({ profile: { universityKind }, programIds }) as BuildChecklistBody;

  it('answers 404 and names the ids that do not exist', async () => {
    rows = [rowA];
    await expect(service.build(body([A, B]))).rejects.toThrow(
      new NotFoundException(`Programs not found: ${B}`),
    );
  });

  it('gives the same result as the engine for the same input', async () => {
    rows = [rowB, rowA]; // the database order differs from the request order
    const result = await service.build(body([A, B], 'public'));

    const expected = buildChecklist({
      profile: { universityKind: 'public' },
      programs: [
        {
          id: A,
          name: 'Program A',
          route: 'uni_assist',
          requiresLanguageTest: true,
        },
        {
          id: B,
          name: 'Program B',
          route: 'direct',
          requiresLanguageTest: false,
        },
      ],
      content,
    });
    const { programs, ...checklist } = result;
    expect(checklist).toEqual(expected);
    expect(programs.map((p) => p.id)).toEqual([A, B]);
  });

  it('returns only the general steps for an empty shortlist', async () => {
    const result = await service.build(body([]));
    expect(result.programs).toEqual([]);
    expect(result.notes).toEqual([]);
    expect(result.steps.length).toBeGreaterThan(0);
  });
  it('looks up the anabin rating from the university key', async () => {
    const withUni = (university?: string) =>
      ({ profile: { university }, programIds: [] }) as BuildChecklistBody;
    const status = async (university?: string) => {
      const r = await service.build(withUni(university));
      return r.steps.find((s) => s.step.key === 'a3_zab_statement')!.status;
    };
    expect(await status('akadimiyya_helwan')).toBe('required'); // H-
    expect(await status('cairo_university')).toBe('conditional'); // H+
    expect(await status('other')).toBe('conditional');
    expect(await status(undefined)).toBe('conditional');
  });
});
