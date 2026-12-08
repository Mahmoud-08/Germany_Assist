import { deriveTopics } from './taxonomy';

describe('deriveTopics', () => {
  it('maps DAAD CS subjects to our specialties and removes duplicates', () => {
    const topics = deriveTopics({
      name: 'Computing',
      areaOfStudy: 'Computer Science',
      subjects: ['Software Engineering', 'Practical Computer Science'],
    });

    expect(topics).toEqual({
      category: 'Computer Science',
      specialties: ['Software Engineering'],
      unmapped: [],
    });
  });

  it('adds specialties from the program name, because DAAD has no cybersecurity subject', () => {
    const topics = deriveTopics({
      name: 'Cyber Security and AI (MSc)',
      areaOfStudy: 'Computer Science',
      subjects: ['Computer Science'],
    });

    expect(topics.specialties).toEqual([
      'Artificial Intelligence',
      'Computer Science (core)',
      'Cybersecurity',
    ]);
  });

  it('works with no subjects, using the name only', () => {
    const topics = deriveTopics({
      name: 'Artificial Intelligence and Data Science',
      areaOfStudy: 'Computer Science',
    });

    expect(topics.specialties).toEqual([
      'Artificial Intelligence',
      'Data Science',
    ]);
  });

  it('falls back to Other for a CS program nothing matches, and lists unknown subjects', () => {
    const topics = deriveTopics({
      name: 'Quantum Computing',
      areaOfStudy: 'Computer Science',
      subjects: ['Quantum Things'],
    });

    expect(topics).toEqual({
      category: 'Computer Science',
      specialties: ['Other'],
      unmapped: ['Quantum Things'],
    });
  });

  it('uses the DAAD area itself as the engineering specialty', () => {
    const topics = deriveTopics({
      name: 'Hydraulic Engineering',
      subjectGroup: 'Engineering Sciences',
      areaOfStudy: 'Civil Engineering',
      subjects: ['Hydraulic Engineering'],
    });

    expect(topics).toEqual({
      category: 'Engineering',
      specialties: ['Civil Engineering'],
      unmapped: [],
    });
  });

  it('reports an engineering area we do not know instead of hiding it', () => {
    const topics = deriveTopics({
      name: 'Something New',
      subjectGroup: 'Engineering Sciences',
      areaOfStudy: 'Brand New Area',
    });

    expect(topics.category).toBe('Engineering');
    expect(topics.specialties).toEqual(['Other']);
    expect(topics.unmapped).toEqual(['Brand New Area']);
  });

  it('gives no category outside CS and engineering', () => {
    const topics = deriveTopics({
      name: 'Marine Biology',
      subjectGroup: 'Mathematics, Natural Sciences',
      areaOfStudy: 'Biology',
    });

    expect(topics.category).toBeNull();
    expect(topics.specialties).toEqual([]);
  });
});
