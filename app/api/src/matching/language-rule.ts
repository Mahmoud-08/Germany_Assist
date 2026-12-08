// The English and German rule of the matching engine (GM-25). It decides one requirement row
// that is `yes` and checkable, against the one test the student told us about. Plain code.
//
// Order of the decision:
//   1. the student's score against the program's score for the same test
//   2. otherwise the student's CEFR level against the required level
//   3. otherwise we cannot compare, and the answer is unknown
// An English row with `moiAccepted: true` also accepts a letter that the degree was taught in
// English (medium of instruction). A passing test is still shown as the reason; otherwise a
// student who can get the letter meets the row, with or without a test.
// A row with `submitLater: true` (proof may be handed in after admission) is met with a note
// when the student has no passing test yet, never unknown or failed (GM-26b).
// We never turn a test score into a CEFR level ourselves: we hold no verified table for that.
import { z } from 'zod';
import { CEFR_LEVELS, Language } from '../profile/profile.rules';
import { YesNoUnknown } from '../generated/prisma/client';
import { MatchCertificate, Verdict } from './matching.types';

const LABEL: Record<Language, string> = {
  english: 'English',
  german: 'German',
};

// The shape of a language `Requirement.value` (see app/api/prisma/seed/programs.ts). Anything that
// does not fit is not a crash: the row just cannot be compared.
const acceptedTest = z.object({
  test: z.string(),
  overall: z.number().optional(),
  level: z.string().optional(),
  sections: z.record(z.string(), z.number()).optional(),
});
const languageValue = z.object({
  cefr: z.enum(CEFR_LEVELS).optional(),
  accepted: z.array(acceptedTest).optional(),
  exemptions: z.string().optional(),
  // The program does not ask for an English test when the degree was taught in English (a medium-of-instruction letter is the usual way to show it).
  moiAccepted: z.boolean().optional(),
  // The proof is needed, but may be handed in after admission (OTH: German A2 by the end of the
  // first year). It cannot block the application, so the row is met, with this note.
  submitLater: z.boolean().optional(),
  submitLaterNote: z.string().optional(),
});
type LanguageValue = z.infer<typeof languageValue>;
type AcceptedTest = z.infer<typeof acceptedTest>;

// Our test key -> how DAAD names it in the accepted list. Tests we cannot name ('other') match
// nothing, so a program that lists tests never accepts them silently.
const TEST_NAME: Record<string, RegExp> = {
  ielts: /^IELTS/i,
  toefl_ibt: /^TOEFL iBT/i,
  goethe: /^Goethe/i,
  telc: /^telc/i,
  testdaf: /^TestDaF/i,
  dsh: /^DSH/i,
};

// The profile takes a TOEFL iBT score on the old 0 to 120 scale. DAAD pages now also list
// "TOEFL iBT (since 2026)" on a different scale, so those scores are never compared.
const isNewToeflScale = (e: AcceptedTest) => /since 2026/i.test(e.test);

function compare(
  language: Language,
  req: LanguageValue,
  cert: MatchCertificate,
): Verdict {
  const label = LABEL[language];
  const entries = req.accepted ?? [];
  const name = TEST_NAME[cert.test];
  const named = name ? entries.filter((e) => name.test(e.test)) : [];

  // 1. Score against score, for the same test.
  if (cert.score !== undefined) {
    const entry = named.find(
      (e) =>
        e.overall !== undefined &&
        !(cert.test === 'toefl_ibt' && isNewToeflScale(e)),
    );
    if (entry) {
      const need = entry.overall!;
      const values = { required: need, yours: cert.score };
      if (cert.score < need) {
        return {
          outcome: 'not_met',
          code: 'score_low',
          values,
          message: `Needs ${entry.test} ${need}, you have ${cert.score}.`,
        };
      }
      if (entry.sections) {
        // We only hold the overall score, not the four section scores.
        return {
          outcome: 'unknown',
          code: 'section_minimums',
          values,
          message: `Your overall ${entry.test} score is enough (needs ${need}), but the program also sets a minimum per section. Check yours.`,
        };
      }
      return {
        outcome: 'met',
        code: 'score_met',
        values,
        message: `${entry.test}: needs ${need}, you have ${cert.score}.`,
      };
    }
  }

  // 2. Level against level.
  if (cert.cefr && req.cefr) {
    const values = { required: req.cefr, yours: cert.cefr };
    if (CEFR_LEVELS.indexOf(cert.cefr) < CEFR_LEVELS.indexOf(req.cefr)) {
      return {
        outcome: 'not_met',
        code: 'level_low',
        values,
        message: `Needs ${label} level ${req.cefr}, you have ${cert.cefr}.`,
      };
    }
    // A program that lists tests only accepts those. No list means any official certificate.
    if (entries.length === 0 || named.length > 0) {
      return {
        outcome: 'met',
        code: 'level_met',
        values,
        message: `${label} level ${req.cefr}: you have ${cert.cefr}.`,
      };
    }
    return {
      outcome: 'unknown',
      code: 'test_not_listed',
      values,
      message: `Your ${label} level is high enough, but the program does not list your test among those it accepts. Check the program page.`,
    };
  }

  return {
    outcome: 'unknown',
    code: 'cannot_compare',
    message: `We cannot compare your ${label} test with this requirement. Check the program page.`,
  };
}

const MOI_HINT =
  'The program does not ask for an English test when the degree was taught in English (medium of instruction, MOI): tell us if your bachelor was taught in English.';

// `value` is the row's JSON as stored, `cert` the student's test for this language (or none),
// `taughtInEnglish` the English-only answer "was your bachelor taught in English?" (only then
// can the university issue the letter).
export function checkLanguage(
  language: Language,
  value: unknown,
  cert: MatchCertificate | undefined,
  taughtInEnglish?: YesNoUnknown,
): Verdict {
  const label = LABEL[language];
  const parsed = languageValue.safeParse(value);
  if (!parsed.success) {
    return {
      outcome: 'unknown',
      code: 'cannot_compare',
      message: `The ${label} requirement is not in a form we can check. See the program page.`,
    };
  }
  const moiAccepted =
    language === 'english' && parsed.data.moiAccepted === true;

  const verdict = cert ? compare(language, parsed.data, cert) : undefined;
  if (verdict?.outcome === 'met') return verdict;

  if (moiAccepted && taughtInEnglish === 'yes') {
    return {
      outcome: 'met',
      code: 'moi_met',
      message:
        'The program does not ask for an English test when the degree was taught in English, and your bachelor was. Ask your university for a medium-of-instruction (MOI) letter and check on the program page how to show it.',
    };
  }

  // Needed later, not to apply: never a fail and never unknown, but the message says it is still
  // required, and shows the student's own result when we have one.
  if (parsed.data.submitLater === true) {
    const level = parsed.data.cefr ? ` level ${parsed.data.cefr}` : '';
    const when = parsed.data.submitLaterNote ?? 'after you are admitted';
    return {
      outcome: 'met',
      code: 'can_submit_later',
      ...(verdict?.values && { values: verdict.values }),
      message:
        `${label}${level} is needed, but you can submit it later: ${when}.` +
        (verdict ? ` For now: ${verdict.message}` : ''),
    };
  }

  if (!verdict) {
    return {
      outcome: 'unknown',
      code: 'no_certificate',
      message:
        `You have not told us a ${label} test yet.` +
        (moiAccepted && taughtInEnglish !== 'no' ? ` ${MOI_HINT}` : ''),
    };
  }

  // A failed test is not a final "no" when the program may waive it: it lists exemptions, or it
  // accepts the MOI letter and the student has not said the degree was taught in Arabic (or another language).
  const mayBeWaived = moiAccepted && taughtInEnglish !== 'no';
  if (
    verdict.outcome === 'not_met' &&
    (mayBeWaived || parsed.data.exemptions)
  ) {
    return {
      ...verdict,
      outcome: 'unknown',
      code: 'exemption_possible',
      message: mayBeWaived
        ? `${verdict.message} ${MOI_HINT}`
        : `${verdict.message} The program lists exemptions, so we cannot rule it out. Check the program page.`,
    };
  }
  return verdict;
}
