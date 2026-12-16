import type {
  InstitutionKind,
  UniversityType,
} from '../generated/prisma/client';

// GM-69: the group a student filters by. Plain rules, no AI.
//
// DAAD only tells us "university" or "applied sciences" (its tyi[] filter). That stays the
// authority: the name only SPLITS DAAD's type into the groups students know, it never moves a
// school across it (a DAAD "university" can never become a Technische Hochschule).
// A name that no rule knows is `unknown`: we never guess (owner, 2026-12-15).
//
// DAAD writes most names in English ("Dresden University of Technology"), some in German
// ("Technische Universität Berlin"), so every rule has both spellings.

// Inside DAAD "university": a technical university. "RWTH" spells out "Rheinisch-Westfälische
// Technische Hochschule", a TU9 member with university status.
const TECHNICAL_UNIVERSITY =
  /\bTechnische Universität\b|\bTechnical University\b|\bUniversity of Technology\b|\bTU\b|\bInstitute of Technology\b|\bRWTH\b/;
// Inside DAAD "university": every other name that says it is a university. "FAU" is
// Friedrich-Alexander-Universität (DAAD lists it as "FAU Erlangen-Nürnberg").
const RESEARCH_UNIVERSITY = /Universit(y|ät)|\bFAU\b/;

// Inside DAAD "applied sciences": dual universities (study plus company work).
const DUAL = /\bDuale Hochschule\b|\bDHBW\b|\bDual University\b/;
// Inside DAAD "applied sciences": universities of applied sciences that renamed themselves
// Technische Hochschule. In English they call themselves "Technical University of Applied
// Sciences". Deggendorf's English name hides it, so it is named exactly.
const TECHNISCHE_HOCHSCHULE =
  /\bTechnische Hochschule\b|\bO?TH\b|\bTHWS\b|\bTechnical University of Applied Sciences\b|^Deggendorf Institute of Technology$/;
const APPLIED_SCIENCES =
  /\bUniversity of Applied Sciences\b|\bFachhochschule\b|\bFH\b|\bHAW\b|\bHochschule\b|\bHTW\b|\bHWR\b/;

export function institutionKind(
  type: UniversityType,
  name: string,
): InstitutionKind {
  const n = name.trim();
  if (type === 'university') {
    if (TECHNICAL_UNIVERSITY.test(n)) return 'technical_university';
    if (RESEARCH_UNIVERSITY.test(n)) return 'research_university';
    return 'unknown';
  }
  if (type === 'applied_sciences') {
    if (DUAL.test(n)) return 'dual';
    if (TECHNISCHE_HOCHSCHULE.test(n)) return 'technische_hochschule';
    if (APPLIED_SCIENCES.test(n)) return 'applied_sciences';
    return 'unknown';
  }
  // Research institutes, schools of art and music, and type unknown: none of the five groups.
  return 'unknown';
}
