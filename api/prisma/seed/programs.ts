// Hand-entered seed data. One entry per program.
// Rules (docs/decisions.md): every fact has a source (url + exact quote), unknown stays unknown,
// nothing is copied wholesale from DAAD. Our own short summaries only.
// All pages below are DAAD "International Programmes 2026/2027" (edition).

export interface Cited {
  quote: string;
}

export type Group = 'eu' | 'non_eu' | 'all';
export type Route = 'uni_assist' | 'direct' | 'unknown';

export interface SeedProgram {
  university: {
    name: string;
    city: string;
    website?: string;
    type: 'university' | 'applied_sciences' | 'research_institute' | 'unknown';
  };
  program: {
    daadRef: string;
    edition: string;
    name: string;
    degreeType: string;
    subjectGroup?: string;
    areaOfStudy?: string;
    teachingLanguages: string[];
    studyModes: string[];
    startTerms: string[];
    durationSemesters: number;
    officialUrl: string;
    extra: Record<string, unknown>;
    // Two checks, both optional; no entry means not done. "Fully checked" is both. checkedAt is the
    // day the pages were read ('YYYY-MM-DD'), sources are the pages (program page, admissions
    // page, regulations PDF, uni-assist...).
    // requirementsCheck (what the student HAS): every source that can hold the matching
    // requirements (English, German, grade, GRE, degree field) was read, not just the DAAD
    // summary. Then a requirement the list does not mention counts as "not required" in matching.
    requirementsCheck?: { checkedAt: string; sources: string[] };
    // stepsCheck (what the student DOES): the same for the application steps (documents, tests,
    // essay, interview, VPD, deadlines). It never affects matching.
    stepsCheck?: { checkedAt: string; sources: string[] };
  } & Cited;
  // DAAD detail page the quotes come from
  sourceUrl: string;
  fees: Array<
    {
      kind: 'tuition' | 'semester_contribution' | 'application_fee' | 'other';
      status: 'yes' | 'no' | 'unknown';
      applicantGroup?: Group;
      amount?: string;
      isApproximate?: boolean;
      currency?: string;
      per?: 'semester' | 'year' | 'once';
      validFor?: string;
    } & Cited
  >;
  requirements: Array<
    {
      type:
        | 'english_level'
        | 'german_level'
        | 'academic_background'
        | 'gpa'
        | 'gre'
        | 'admission_test'
        | 'other';
      status: 'yes' | 'no' | 'unknown';
      isCheckable: boolean;
      value?: Record<string, unknown>;
      // The page this quote was read on, when it is not the program's DAAD page (the university's
      // own program page, a regulations PDF...). Default: the program's `sourceUrl`.
      sourceUrl?: string;
    } & Cited
  >;
  deadlines: Array<
    {
      intake: 'winter' | 'summer';
      applicantGroup: Group;
      // dates are optional: some pages only say "see our website"
      opensMonth?: number;
      opensDay?: number;
      closesMonth?: number;
      closesDay?: number;
      applicationRoute: Route;
      applicationUrl?: string;
    } & Cited
  >;
}

// Subject group and area of study come from the DAAD search filter used to find these
// programs (Mathematics, Natural Sciences > Computer Science). Per-program subjects
// (Artificial Intelligence / Data Science) are not shown on the detail pages, so they stay empty.
const SUBJECT_GROUP = 'Mathematics, Natural Sciences';
const AREA_OF_STUDY = 'Computer Science';
const EDITION = '2026/2027';

export const programs: SeedProgram[] = [
  // ---------------------------------------------------------------- BTU Cottbus (DAAD 8322)
  {
    sourceUrl:
      'https://www2.daad.de/deutschland/studienangebote/international-programmes/en/detail/8322/',
    university: {
      name: 'Brandenburg University of Technology Cottbus-Senftenberg',
      city: 'Cottbus',
      website: 'https://www.b-tu.de/',
      type: 'university',
    },
    program: {
      daadRef: '8322',
      edition: EDITION,
      name: 'Artificial Intelligence',
      degreeType: 'Master of Science',
      subjectGroup: SUBJECT_GROUP,
      areaOfStudy: AREA_OF_STUDY,
      teachingLanguages: ['English'],
      studyModes: ['full_time'],
      startTerms: ['winter', 'summer'],
      durationSemesters: 4,
      officialUrl: 'https://www.b-tu.de/en/artificial-intelligence-ms/',
      quote: 'The programme is designed to be completed entirely in English.',
      extra: {
        courseOrganisation:
          '4 semesters of 30 credit points; three mandatory elective blocks, seminars or labs, one general studies course, a thesis and a mandatory internship',
        internshipMandatory: true,
        combinedMasterPhd: false,
        jointDegree: false,
        integratedGermanCourses: false,
        fundingWithinUniversity: true,
      },
    },
    fees: [
      {
        kind: 'tuition',
        status: 'no',
        quote: 'Tuition fees per semester None',
      },
      {
        kind: 'semester_contribution',
        status: 'yes',
        amount: '391.80',
        currency: 'EUR',
        per: 'semester',
        validFor: 'winter semester 2026/27',
        quote:
          'the university does charge a semester fee each semester (currently: winter semester 2026/27: 391.80 EUR)',
      },
    ],
    requirements: [
      {
        type: 'german_level',
        status: 'no',
        isCheckable: true,
        quote: 'No minimum language level required',
      },
      {
        type: 'english_level',
        status: 'yes',
        isCheckable: true,
        value: {
          cefr: 'B2',
          accepted: [
            { test: 'Cambridge English Qualifications', level: 'B2 First' },
            {
              test: 'TOEFL iBT (since 2026)',
              overall: 4.5,
              sections: {
                reading: 4,
                listening: 4.5,
                speaking: 4,
                writing: 4.5,
              },
            },
            {
              test: 'TOEFL iBT (before 2026)',
              overall: 79,
              sections: {
                reading: 19,
                listening: 20,
                speaking: 19,
                writing: 20,
              },
            },
            { test: 'UNIcert English', level: 'UNIcert II' },
            { test: 'IELTS Academic', overall: 6 },
          ],
          exemptions: 'see the course website',
        },
        quote: 'B2 required, please provide an official language certificate',
      },
      {
        type: 'academic_background',
        status: 'yes',
        isCheckable: false,
        value: {
          summary:
            'Bachelor degree or equivalent in a programme closely related to computer science (for example AI, or mathematics with a computer science focus)',
        },
        quote:
          "Admission requirements include a first qualifying degree (at least a Bachelor's degree) or a qualification equivalent to this in a programme closely related to Computer Sciences",
      },
      // No GPA, GRE or document rows: the page does not state them, so they stay unknown
      // (a missing requirement row means unknown).
    ],
    deadlines: [
      {
        intake: 'winter',
        applicantGroup: 'eu',
        opensMonth: 3,
        opensDay: 1,
        closesMonth: 8,
        closesDay: 15,
        applicationRoute: 'uni_assist',
        applicationUrl: 'https://my.uni-assist.de/',
        quote:
          'The following is valid for applicants from: EU countries For the winter semester: 1 March - 15 August',
      },
      {
        intake: 'winter',
        applicantGroup: 'non_eu',
        opensMonth: 3,
        opensDay: 1,
        closesMonth: 7,
        closesDay: 15,
        applicationRoute: 'uni_assist',
        applicationUrl: 'https://my.uni-assist.de/',
        quote:
          'The following is valid for applicants from: non-EU countries For the winter semester: 1 March - 15 July',
      },
      {
        // opens in November, closes in February: the window crosses new year
        intake: 'summer',
        applicantGroup: 'eu',
        opensMonth: 11,
        opensDay: 1,
        closesMonth: 2,
        closesDay: 15,
        applicationRoute: 'uni_assist',
        applicationUrl: 'https://my.uni-assist.de/',
        quote:
          'The following is valid for applicants from: EU countries For the summer semester: 1 November - 15 February',
      },
      {
        intake: 'summer',
        applicantGroup: 'non_eu',
        opensMonth: 11,
        opensDay: 1,
        closesMonth: 1,
        closesDay: 15,
        applicationRoute: 'uni_assist',
        applicationUrl: 'https://my.uni-assist.de/',
        quote:
          'The following is valid for applicants from: non-EU countries For the summer semester: 1 November - 15 January',
      },
    ],
  },

  // ---------------------------------------------------------------- University of Bonn (DAAD 11006)
  {
    sourceUrl:
      'https://www2.daad.de/deutschland/studienangebote/international-programmes/en/detail/11006/',
    university: {
      name: 'University of Bonn',
      city: 'Bonn',
      website: 'https://www.uni-bonn.de/de',
      type: 'university',
    },
    program: {
      daadRef: '11006',
      edition: EDITION,
      name: 'Artificial Intelligence',
      degreeType: 'Master of Science',
      subjectGroup: SUBJECT_GROUP,
      areaOfStudy: AREA_OF_STUDY,
      teachingLanguages: ['English'],
      studyModes: ['full_time'],
      startTerms: ['winter'],
      durationSemesters: 4,
      officialUrl:
        'https://www.informatik.uni-bonn.de/en/studies/master-programs/master-artificial-intelligence',
      quote: 'Courses are held completely in English.',
      extra: {
        inCooperationWith:
          'Lamarr Institute for Machine Learning and Artificial Intelligence',
        combinedMasterPhd: false,
        jointDegree: false,
        integratedGermanCourses: false,
        fundingWithinUniversity: false,
        thesisEcts: 32,
      },
    },
    fees: [
      {
        kind: 'tuition',
        status: 'no',
        quote: 'Tuition fees per semester None',
      },
      {
        kind: 'semester_contribution',
        status: 'yes',
        amount: '350',
        isApproximate: true,
        currency: 'EUR',
        per: 'semester',
        quote:
          'all students must pay the semester fee of about 350 EUR per semester',
      },
    ],
    requirements: [
      {
        type: 'german_level',
        status: 'no',
        isCheckable: true,
        quote: 'No minimum language level required',
      },
      {
        type: 'english_level',
        status: 'yes',
        isCheckable: true,
        value: {
          cefr: 'C1',
          accepted: [
            { test: 'Cambridge English Qualifications', level: 'C1 Advanced' },
            { test: 'IELTS Academic', overall: 7 },
            { test: 'TOEFL iBT (since 2026)', overall: 5 },
            { test: 'TOEFL iBT (before 2026)', overall: 95 },
          ],
          exemptions: 'see the course website',
        },
        quote: 'C1 required, please provide an official language certificate',
      },
      {
        type: 'academic_background',
        status: 'yes',
        isCheckable: false,
        value: {
          summary:
            'University degree (domestic or foreign) in a relevant subject',
        },
        quote: 'University degree (domestic or foreign) in a relevant subject',
      },
      {
        type: 'academic_background',
        status: 'yes',
        isCheckable: false,
        value: {
          minEcts: {
            mathematicalFoundations: 18,
            algorithmsComplexityFormalLanguages: 14,
            programmingSoftwareTechnologyInformationSystems: 20,
          },
        },
        quote:
          'Completed course work in the areas of mathematical foundations (18 ECTS), algorithms and complexity theory and formal languages (14 ECTS), programming, software technology and information systems (20 ECTS)',
      },
      {
        type: 'academic_background',
        status: 'yes',
        isCheckable: false,
        value: { bachelorThesisEcts: 12 },
        quote: "Bachelor's thesis worth 12 ECTS",
      },
      // No GPA row: the page states no minimum grade.
    ],
    deadlines: [
      {
        // No dates on the DAAD page, only a link to the university's application page.
        intake: 'winter',
        applicantGroup: 'all',
        applicationRoute: 'unknown',
        applicationUrl:
          'https://www.informatik.uni-bonn.de/en/studies/master-programs/master-program-application',
        quote:
          'There is an application period that is open for everyone, and one for specific European countries.',
      },
    ],
  },

  // ---------------------------------------------------------------- HHU Düsseldorf (DAAD 6937)
  {
    sourceUrl:
      'https://www2.daad.de/deutschland/studienangebote/international-programmes/en/detail/6937/',
    university: {
      name: 'Heinrich Heine University Düsseldorf',
      city: 'Düsseldorf',
      website: 'https://www.hhu.de/',
      type: 'university',
    },
    program: {
      daadRef: '6937',
      edition: EDITION,
      name: 'Artificial Intelligence and Data Science',
      degreeType: 'Master of Science',
      subjectGroup: SUBJECT_GROUP,
      areaOfStudy: AREA_OF_STUDY,
      teachingLanguages: ['English'],
      studyModes: ['full_time'],
      startTerms: ['winter'],
      durationSemesters: 4,
      officialUrl:
        'https://www.heicad.hhu.de/lehre/masters-programme-ai-and-data-science',
      quote: 'Courses are held in English (100%).',
      extra: {
        restrictedAdmission: true,
        combinedMasterPhd: false,
        jointDegree: false,
        integratedGermanCourses: false,
        fundingWithinUniversity: false,
        // The DAAD page contradicts itself on the semester fee. We store the higher figure (350)
        // so a student budgets safely. A human should still check the university site.
        dataIssues: [
          'Description says a semester contribution of approx. 300 EUR, the costs section says approx. 350 EUR',
        ],
      },
    },
    fees: [
      {
        kind: 'tuition',
        status: 'no',
        quote: 'Tuition fees per semester None',
      },
      {
        kind: 'semester_contribution',
        status: 'yes',
        amount: '350',
        isApproximate: true,
        currency: 'EUR',
        per: 'semester',
        quote:
          'A semester fee of approx. 350 EUR is required upon registration/enrolment as a student or doctoral researcher.',
      },
    ],
    requirements: [
      {
        type: 'german_level',
        status: 'no',
        isCheckable: true,
        quote: 'No minimum language level required',
      },
      {
        type: 'english_level',
        status: 'yes',
        isCheckable: true,
        value: {
          cefr: 'B2',
          accepted: [
            {
              test: 'TOEFL iBT (since 2026)',
              overall: 4,
              sections: { reading: 4, listening: 4, speaking: 4, writing: 4 },
            },
            { test: 'IELTS Academic', overall: 6 },
            { test: 'Cambridge English Qualifications', level: 'B2 First' },
          ],
        },
        quote: 'B2 required, please provide an official language certificate',
      },
      {
        type: 'gpa',
        status: 'yes',
        isCheckable: true,
        // Convention: every grade requirement is stored as a German grade (1.0 is best, so
        // "not below 2.5" means 2.5 or better). The student's grade is converted at intake (GM-24).
        value: { worstAllowedGermanGrade: 2.5 },
        quote:
          "The final grade of your Bachelor's degree must not be below 2.5 with respect to the German grading system.",
      },
      {
        type: 'academic_background',
        status: 'yes',
        isCheckable: false,
        value: {
          summary:
            'Bachelor degree in mathematics, computer science, physics, electrical engineering or a related area, including analysis I and II, linear algebra I and stochastics I or numerics I (30 ECTS together)',
          examBoardDecides: true,
        },
        quote:
          "In brief, you need a Bachelor's degree in Mathematics, Computer Science, Physics, Electrical Engineering or a related area, whose curricula include the modules Analysis I + II, Linear Algebra I, and either Stochastics I or Numerics I, that together comprise 30 ECTS",
      },
    ],
    deadlines: [
      {
        // No dates on the DAAD page, only a link to the programme's application page.
        intake: 'winter',
        applicantGroup: 'all',
        applicationRoute: 'unknown',
        applicationUrl:
          'https://www.heicad.hhu.de/lehre/masters-programme-ai-and-data-science/application',
        quote:
          'Please see our website for information about the application period',
      },
    ],
  },

  // ---------------------------------------------------------------- OTH Amberg-Weiden (DAAD 8977)
  {
    sourceUrl:
      'https://www2.daad.de/deutschland/studienangebote/international-programmes/en/detail/8977/',
    university: {
      name: 'Ostbayerische Technische Hochschule Amberg-Weiden (OTH)',
      city: 'Amberg',
      website: 'https://www.oth-aw.de/',
      // Source: DAAD's "Type of institution" filter (University of applied sciences).
      type: 'applied_sciences',
    },
    program: {
      daadRef: '8977',
      edition: EDITION,
      // Matching requirements read in full (2026-10-31, two research passes, quotes re-checked):
      // GRE and GMAT are not mentioned in any of these. No stepsCheck: whether the aptitude
      // essay applies is still open (see extra.openQuestions).
      requirementsCheck: {
        checkedAt: '2026-10-31',
        sources: [
          'https://www.oth-aw.de/en/studies/study-offers/study-programmes/master/artificial-intelligence-industrial-applications/',
          'https://www.oth-aw.de/files/oth-aw/Studiengaenge/Master/MAI/Dokumente/StudyRegulations_MAI_2025_09_30.pdf',
          'https://www.oth-aw.de/files/oth-aw/Studiengaenge/Master/MAI/Dokumente/MAI_konsolidierte_Fassung_Stand_25.06.2025.pdf',
          'https://www.oth-aw.de/files/oth-aw/Formalia/Gesetze-Verordnungen/Konsolidierte_Fassung_der_7._AEnderungssatzung_v._24.03.2026.pdf',
          'https://www.oth-aw.de/files/oth-aw/Formalia/Gesetze-Verordnungen/Rahmensatzung_ueber_die_Durchfuehrung_von_Eignungsverfahren_fuer_Masterstudiengaenge_an_der_OTH_Amberg-Weiden.pdf',
          'https://www.oth-aw.de/files/oth-aw/Formalia/Gesetze-Verordnungen/Satzungen/ASPO_2024_konsolidierte_Fassung_der_4._AEnderungssatzung.pdf',
          'https://www2.daad.de/deutschland/studienangebote/international-programmes/en/detail/8977/',
        ],
      },
      name: 'Artificial Intelligence for Industrial Applications (MSc)',
      degreeType: 'Master of Science',
      subjectGroup: SUBJECT_GROUP,
      areaOfStudy: AREA_OF_STUDY,
      teachingLanguages: ['English'],
      studyModes: ['full_time', 'part_time'],
      startTerms: ['winter', 'summer'],
      durationSemesters: 4,
      officialUrl:
        'https://www.oth-aw.de/en/studies/study-offers/study-programmes/master/artificial-intelligence-industrial-applications/',
      quote: 'Courses are held 100 percent in English.',
      extra: {
        // our own summary: the plan has a bridge semester first, then three semesters
        studyPlan: 'one bridge semester followed by three Master semesters',
        // Research of 2026-10-31 (OTH program page, study regulations, international page).
        // Sources disagree on two things, kept here so a person can decide:
        // - deadlines: the study regulations (§5(7)) say 15 July / 15 January ("the university
        //   may extend these deadlines"); the program page, DAAD and the live application
        //   portal say 15 April to 8 June and 1 November to 8 December, which is what we store.
        // - degree verification: the program FAQ says applicants "must have their credentials
        //   reviewed and approved by uni-assist"; the regulations (§5(3)) only say they are
        //   "advised" to. The route below follows the FAQ (apply to OTH and upload the VPD).
        researchNote:
          'Deadlines and uni-assist/VPD differ between OTH sources, see the comment in the seed',
        // Second research pass (2026-10-31). Open: the framework statute on aptitude procedures
        // (30.09.2022) applies "only if the program's own regulations set no rules of their own"
        // (§1), but the SPO §6 itself says the procedure follows that statute, and its §5(3) asks
        // for an essay of at least 1000 words that the SPO and the program page never mention.
        // Ask OTH whether an essay is required before marking this program fully checked.
        openQuestions: [
          'Is an essay of at least 1000 words (framework statute §5(3)) part of the aptitude procedure for this program? The study regulations and the program page never mention one.',
        ],
        // Binding rules also say: missing credits or the degree certificate by the SPO date leads
        // to de-registration (enrolment statute §8(7)(b), (c)); the certificate is due within two
        // semesters (SPO §5(4)). uni-assist's Egypt page: a private university needs the Supreme
        // Council of Universities accreditation, else a certificate of equivalence from the
        // Ministry of Higher Education (researcher-reported, not re-checked).
        applicationRouteEvidence: {
          quote: 'must have their credentials reviewed and approved by uni-assist',
          url: 'https://www.oth-aw.de/en/studies/study-offers/study-programmes/master/artificial-intelligence-industrial-applications/',
        },
        combinedMasterPhd: false,
        jointDegree: false,
        integratedGermanCourses: false,
        fundingWithinUniversity: false,
      },
    },
    fees: [
      {
        kind: 'tuition',
        status: 'yes',
        applicantGroup: 'non_eu',
        amount: '500',
        currency: 'EUR',
        per: 'semester',
        quote:
          'The following tuition fees apply for applicants from: non-EU countries 500 EUR',
      },
      {
        kind: 'semester_contribution',
        status: 'yes',
        amount: '87',
        currency: 'EUR',
        per: 'semester',
        quote:
          'All students need to pay a semester contribution of 87 EUR (student union fee).',
      },
      {
        kind: 'application_fee',
        status: 'yes',
        amount: '50',
        currency: 'EUR',
        per: 'once',
        quote:
          'Please note that there is a non-refundable 50 EUR application fee for each study programme application.',
      },
    ],
    requirements: [
      {
        // The binding enrolment statute (consolidated after the 7th amendment of 24.03.2026),
        // §3(5) sentence 2, read 2026-10-31; OTH's program page says the same. Required, but only
        // by the end of the first year, so it does not block the application. Missing the date
        // means de-registration (§8(7)(a)), so the note says so. No accepted-test list: the
        // statute names none for A2 (DAAD gives Goethe only as an example, "e.g.").
        type: 'german_level',
        status: 'yes',
        isCheckable: true,
        value: {
          cefr: 'A2',
          submitLater: true,
          submitLaterNote:
            'by the end of the first year at the latest (you are de-registered if the proof is missing by then)',
        },
        quote:
          'Der Nachweis der Deutschkenntnisse für englischsprachige Studiengänge kann bis zum Ende des ersten Studienjahres nachgeholt werden.',
        sourceUrl:
          'https://www.oth-aw.de/files/oth-aw/Formalia/Gesetze-Verordnungen/Konsolidierte_Fassung_der_7._AEnderungssatzung_v._24.03.2026.pdf',
      },
      {
        // Binding list: enrolment statute §3(6) sentence 2, read 2026-10-31. The list is not
        // exhaustive ("insbesondere"), and TOEFL Home Edition is excluded. Scores as the statute
        // gives them (the "at least" sign does not survive text extraction, so the scores were
        // read in order: IELTS 6, Oxford 130, PTE 65, TOEFL iBT 80, Cambridge 165). Lower sources
        // disagree: the welcome guide says TOEFL 71 (more lenient, not used) and the FAQ lists
        // TOEIC 780 (not on the binding list, not excluded either).
        type: 'english_level',
        status: 'yes',
        isCheckable: true,
        value: {
          cefr: 'B2',
          accepted: [
            { test: 'IELTS (Academic & General)', overall: 6 },
            { test: 'TOEFL iBT (not Home Edition)', overall: 80 },
            { test: 'Cambridge English Qualification', overall: 165 },
            { test: 'Oxford Test of English', overall: 130 },
            { test: 'PTE Academic', overall: 65 },
            { test: 'telc English', level: 'B2' },
          ],
          // OTH's study regulations (SPO) §5(5) sentence 3, read 2026-10-31: no proof is needed
          // when the university entrance qualification or the degree was obtained in English.
          // The enrolment statute §3(6) sentence 1 ties the requirement to a "non-English-
          // speaking institution" ("nicht-englischsprachigen Bildungseinrichtung"). No document
          // says how this is proved or mentions an MOI letter, and the examination board
          // decides, so the match message tells the student to check. The student's answer
          // "was your bachelor taught in English?" is the condition.
          moiAccepted: true,
          moiEvidence: {
            quote:
              'Proof is not required if the university entrance qualification or university degree was obtained in English.',
            url: 'https://www.oth-aw.de/files/oth-aw/Studiengaenge/Master/MAI/Dokumente/StudyRegulations_MAI_2025_09_30.pdf',
          },
        },
        quote:
          'BewerberInnen, die ihre Hochschulzugangsberechtigung und/oder ihren ersten Hochschulabschluss an einer nicht-englischsprachigen Bildungseinrichtung erworben haben, müssen in englischsprachigen Studiengängen den Nachweis ausreichender Kenntnisse der englischen Sprache vorlegen.',
        sourceUrl:
          'https://www.oth-aw.de/files/oth-aw/Formalia/Gesetze-Verordnungen/Konsolidierte_Fassung_der_7._AEnderungssatzung_v._24.03.2026.pdf',
      },
      {
        // OTH program page, read 2026-10-31. The SPO (§5(3)) says "good" or better and
        // converts with the modified Bavarian formula.
        type: 'gpa',
        status: 'yes',
        isCheckable: true,
        value: { worstAllowedGermanGrade: 2.5 },
        quote: 'equal to a grade of 2.5 or better in the German system',
        sourceUrl:
          'https://www.oth-aw.de/en/studies/study-offers/study-programmes/master/artificial-intelligence-industrial-applications/',
      },
      {
        // OTH's study regulations (SPO) §5(1)a, read 2026-10-31. Our reading of the named
        // fields in our field list (the owner reviews it): every computer science specialty with a
        // technical focus, electrical engineering, and mechatronics. Applied Informatics (medical,
        // media, geo informatics) and Information Systems and Management are NOT on the list, and
        // neither is any other engineering area: for those the examination board decides
        // ("boardDecides"), which the match shows as "not known yet", never as a no. "Technically
        // oriented mathematics" (program page) has no field in our list.
        type: 'academic_background',
        status: 'yes',
        isCheckable: true,
        value: {
          summary:
            'First degree in a relevant engineering or natural science subject, such as computer science, electrical engineering and information technology, or mechatronics and digital automation',
          acceptedFields: [
            'Computer Science (core)',
            'Artificial Intelligence',
            'Data Science',
            'Software Engineering',
            'Computer Engineering and Systems',
            'Cybersecurity',
            'Electrical Engineering',
            'Mechatronics, Systems Engineering',
          ],
          boardDecides: true,
          boardDecidesQuote:
            'The examination board will decide on the relevance of the degree program.',
        },
        quote:
          'In addition to degree programs in computer science, electrical engineering and information technology, mechatronics, and digital automation, technical computer science, comparable computer science degree programs with a technical focus are also considered relevant.',
        sourceUrl:
          'https://www.oth-aw.de/files/oth-aw/Studiengaenge/Master/MAI/Dokumente/StudyRegulations_MAI_2025_09_30.pdf',
      },
      {
        // The credits the degree needs, same SPO paragraph. We do not ask for the student's
        // credits yet, so the match shows this as a "check yourself" row.
        type: 'academic_background',
        status: 'yes',
        isCheckable: false,
        value: { kind: 'ects', minimumEcts: 180, usualEcts: 210 },
        quote:
          'A successfully completed university degree or equivalent qualification, generally comprising 210 ECTS credits, but at least 180 ECTS credits.',
        sourceUrl:
          'https://www.oth-aw.de/files/oth-aw/Studiengaenge/Master/MAI/Dokumente/StudyRegulations_MAI_2025_09_30.pdf',
      },
      {
        type: 'other',
        status: 'yes',
        isCheckable: false,
        value: {
          kind: 'degree_verification',
          body: 'uni-assist (given as an example)',
        },
        quote:
          'Applicants from outside the European Union need to have their degree verified by an independent organisation (e.g. uni-assist) before applying to the university.',
      },
      {
        type: 'admission_test',
        status: 'yes',
        isCheckable: false,
        // taken before acceptance; the page gives no date, so date stays null (not guessed)
        value: { kind: 'aptitude', mode: 'online', date: null, dateNote: null },
        quote:
          'In addition, an aptitude test will take place online, which tests the technical aptitude in the competence fields of computer science and mathematics.',
      },
    ],
    deadlines: [
      {
        intake: 'winter',
        applicantGroup: 'all',
        opensMonth: 4,
        opensDay: 15,
        closesMonth: 6,
        closesDay: 8,
        applicationRoute: 'uni_assist',
        applicationUrl:
          'https://www3.primuss.de/cgi-bin/bew_anmeldung_v3/index.pl?FH=fhaw',
        quote: 'Winter semester application period: 15 April to 8 June',
      },
      {
        intake: 'summer',
        applicantGroup: 'all',
        opensMonth: 11,
        opensDay: 1,
        closesMonth: 12,
        closesDay: 8,
        applicationRoute: 'uni_assist',
        applicationUrl:
          'https://www3.primuss.de/cgi-bin/bew_anmeldung_v3/index.pl?FH=fhaw',
        quote: 'Summer semester application period: 1 November to 8 December',
      },
    ],
  },

  // ---------------------------------------------------------------- Deggendorf IT (DAAD 7124)
  {
    sourceUrl:
      'https://www2.daad.de/deutschland/studienangebote/international-programmes/en/detail/7124/',
    university: {
      name: 'Deggendorf Institute of Technology',
      city: 'Deggendorf',
      website: 'https://www.th-deg.de/',
      // Source: DAAD's "Type of institution" filter (University of applied sciences).
      type: 'applied_sciences',
    },
    program: {
      daadRef: '7124',
      edition: EDITION,
      name: 'MSc Artificial Intelligence and Data Science',
      degreeType: 'Master of Science',
      subjectGroup: SUBJECT_GROUP,
      areaOfStudy: AREA_OF_STUDY,
      teachingLanguages: ['English'],
      // The page does not say full-time or part-time, so the list stays empty (unknown).
      studyModes: [],
      startTerms: ['winter', 'summer'],
      durationSemesters: 4,
      officialUrl: 'https://th-deg.de/aid-m-en',
      quote:
        'All courses are taught 100% in English, with the exception of the compulsory German or Czech language courses.',
      extra: {
        jointDegree: true,
        partnerUniversity: 'University of South Bohemia',
        // our own summary of the course organisation
        partnerSemester:
          'at least the second semester is spent at the partner university',
        internshipMandatory: true,
        compulsoryLanguageCourse: 'German or Czech',
        integratedGermanCourses: true,
        integratedEnglishCourses: true,
        combinedMasterPhd: false,
        fundingWithinUniversity: true,
      },
    },
    fees: [
      {
        kind: 'tuition',
        status: 'yes',
        applicantGroup: 'non_eu',
        amount: '500',
        currency: 'EUR',
        per: 'semester',
        quote:
          'The following tuition fees apply for applicants from: non-EU countries Switzerland United Kingdom 500 EUR',
      },
      {
        kind: 'tuition',
        status: 'no',
        applicantGroup: 'eu',
        amount: '0',
        currency: 'EUR',
        per: 'semester',
        quote:
          'The following tuition fees apply for applicants from: EU countries Iceland Norway Liechtenstein 0 EUR',
      },
      {
        kind: 'semester_contribution',
        status: 'yes',
        amount: '87',
        currency: 'EUR',
        per: 'semester',
        validFor: 'summer semester 2027',
        quote:
          'The student union fee for all students will be adjusted to 87 EUR for the summer semester 2027.',
      },
      {
        kind: 'semester_contribution',
        status: 'yes',
        amount: '92',
        currency: 'EUR',
        per: 'semester',
        validFor: 'from winter semester 2027/28',
        quote:
          'From the winter semester 2027/28 onwards, the student union fee will be 92 EUR.',
      },
      {
        kind: 'application_fee',
        status: 'yes',
        applicantGroup: 'non_eu',
        amount: '60',
        currency: 'EUR',
        per: 'once',
        quote:
          'Additionally, international students from non-EU/EEA countries are required to pay the application fee of 60 EUR.',
      },
    ],
    requirements: [
      {
        type: 'german_level',
        status: 'no',
        isCheckable: true,
        quote: 'No minimum language level required',
      },
      {
        type: 'english_level',
        status: 'yes',
        isCheckable: true,
        value: {
          cefr: 'B2',
          accepted: [
            { test: 'TOEFL iBT (before 2026)', overall: 72 },
            { test: 'TOEIC', sections: { reading: 385, listening: 400 } },
            { test: 'IELTS Academic', overall: 5.5 },
            { test: 'telc English', level: 'telc English B2' },
            { test: 'PTE Academic', overall: 59 },
          ],
          exemptions: 'see the course website',
        },
        quote: 'B2 required, please provide an official language certificate',
      },
      {
        type: 'academic_background',
        status: 'yes',
        isCheckable: false,
        // credits are not collected at intake, so this is shown as "check manually"
        value: {
          minCreditsComputerScience: 90,
          minCreditsAiOrDataScience: 18,
        },
        quote:
          "The eligibility requirements are a Bachelor's degree and at least 90 credit points from the field of computer science including 18 credits from the fields of artificial intelligence and/or data science.",
      },
      {
        type: 'other',
        status: 'yes',
        isCheckable: false,
        value: { kind: 'admission_test' },
        quote:
          'In addition, an admission test has to be completed successfully.',
      },
    ],
    deadlines: [
      {
        intake: 'summer',
        applicantGroup: 'all',
        opensMonth: 10,
        opensDay: 15,
        closesMonth: 11,
        closesDay: 15,
        applicationRoute: 'unknown',
        applicationUrl: 'https://www.th-deg.de/en/apply#international',
        quote:
          '15 October to 15 November for March entries (summer semester at DIT )',
      },
      {
        // The winter semester is at the partner university, which only gives "mid-January".
        intake: 'winter',
        applicantGroup: 'all',
        applicationRoute: 'direct',
        applicationUrl:
          'https://www.prf.jcu.cz/en/admissions/admission-documents',
        quote:
          'The application deadline for the winter semester at the University of South Bohemia is in mid-January. Applications for the winter semester must be submitted directly on the USB portal',
      },
    ],
  },
];
