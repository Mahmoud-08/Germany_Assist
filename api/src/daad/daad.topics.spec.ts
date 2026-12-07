import { buildTagIndex, DaadTags, topicsFor } from './daad.topics';

// Ids: 1 = CS only (AI), 2 = one engineering area, 3 = two areas, 4 = CS and Electrical Engineering,
// 5 = a CS-like program DAAD files under other subjects (no area), 6 = fine arts, no area.
const tags: DaadTags = {
  areas: {
    'Computer Science': [1, 4],
    'Mechanical Engineering': [2, 3],
    'Electrical Engineering': [3, 4],
  },
  csSubjects: { 'Artificial Intelligence': [1], 'Computer Science': [4] },
  institutionTypes: {
    university: [1, 3, 5],
    applied_sciences: [2, 4],
    fine_arts: [6],
  },
};
const index = buildTagIndex(tags);
const topics = (id: number, name: string, mainSubject?: string) =>
  topicsFor({ id, name, mainSubject, tags: index });

describe('topicsFor', () => {
  it('Computer Science only: category, group, area and specialties from the CS subjects', () => {
    expect(
      topics(1, 'Applied Intelligence', 'Artificial Intelligence'),
    ).toMatchObject({
      category: 'Computer Science',
      subjectGroup: 'Mathematics, Natural Sciences',
      areaOfStudy: 'Computer Science',
      specialties: ['Artificial Intelligence'],
      subjects: ['Artificial Intelligence'],
      universityType: 'university',
    });
  });

  it('Engineering: the specialty is the area itself, and all areas are kept', () => {
    expect(topics(2, 'Machines')).toMatchObject({
      category: 'Engineering',
      subjectGroup: 'Engineering Sciences',
      areaOfStudy: 'Mechanical Engineering',
      specialties: ['Mechanical Engineering'],
      universityType: 'applied_sciences',
    });
    expect(topics(3, 'Machines and Power').specialties).toEqual([
      'Electrical Engineering',
      'Mechanical Engineering',
    ]);
  });

  it('in both: a CS main subject makes it CS, anything else Engineering, and both specialty sets are kept', () => {
    const cs = topics(4, 'Embedded Systems', 'Computer Science');
    const eng = topics(4, 'Embedded Systems', 'Electrical Engineering');
    expect(cs.category).toBe('Computer Science');
    expect(eng.category).toBe('Engineering');
    for (const t of [cs, eng]) {
      expect(t.specialties).toEqual(
        expect.arrayContaining([
          'Computer Science (core)',
          'Electrical Engineering',
        ]),
      );
    }
  });

  it('a program with no area has no category and says why', () => {
    const t = topics(6, 'Sound Design');
    expect(t.category).toBeNull();
    expect(t.unmapped.join()).toContain('no area of study');
    expect(t.universityType).toBe('unknown'); // fine arts: no value of its own
  });
});
