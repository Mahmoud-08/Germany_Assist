import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  getProfileOptions,
  validateProfile,
  ValidationError,
  type ProfileOptions,
} from '../api/client';
import {
  EducationStep,
  GradesStep,
  TestsStep,
  PreferencesStep,
} from '../components/profile/ProfileSteps';
import { GermanGradeNote } from '../components/profile/GermanGradeNote';
import { PageHeader } from '../components/ui/PageHeader';
import {
  categoryOfSpecialty,
  LABELS,
  optionLabel,
  universityOptions,
} from '../components/profile/profileOptions';
import {
  clearProfile,
  EMPTY_FORM,
  formToProfile,
  loadProfile,
  profileToForm,
  saveProfile,
  useProfile,
  type ProfileForm,
} from '../lib/profile';

// The profile fields each question screen owns. An API message belongs to a screen when its field
// ('gpa', 'english.score') is one of these, so a missing answer on a LATER screen never blocks Next.
const STEP_FIELDS = [
  [
    'degree',
    'fieldCategory',
    'field',
    'university',
    'graduationStatus',
    'graduationDate',
  ],
  ['gradingSystem', 'gpa', 'minPassGrade'],
  ['english', 'taughtInEnglish', 'german', 'greStatus'],
  ['targetIntake', 'preferences'],
];
const belongsTo = (step: number, field: string) =>
  STEP_FIELDS[step].some((f) => field === f || field.startsWith(`${f}.`));

const STEPS = ['Education', 'Grades', 'Tests', 'Preferences', 'Review'];
const REVIEW = STEPS.length - 1;

// Waits for the saved profile before showing the form: the inputs start from the saved answers,
// so the form must not be built from an empty "still loading" profile (GM-42).
export function ProfilePage() {
  const { status, error } = useProfile();

  if (status === 'error') {
    return (
      <main className="flex flex-col gap-6">
        <PageHeader eyebrow="Intake · 5 short screens" title="Your profile" />
        <div role="alert" className="error">
          <p>Could not load your profile: {error}</p>
          <button type="button" onClick={loadProfile}>
            Retry
          </button>
        </div>
      </main>
    );
  }
  if (status !== 'ready') {
    return (
      <main className="flex flex-col gap-6">
        <PageHeader eyebrow="Intake · 5 short screens" title="Your profile" />
        <p aria-live="polite">Loading your profile…</p>
      </main>
    );
  }
  return <ProfileEditor />;
}

function ProfileEditor() {
  const saved = useProfile().profile;
  // The inputs start from the saved profile, so a refresh brings the answers back.
  const [form, setForm] = useState<ProfileForm>(() => profileToForm(saved));
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false); // also true while a screen is being checked
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  // The degree and field lists come from the API. null while loading, or if loading failed.
  const [options, setOptions] = useState<ProfileOptions | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getProfileOptions(controller.signal)
      .then((o) => {
        setOptions(o);
        // A university saved before the list existed (free text) is not a key: ask again.
        const known = universityOptions(o).map((u) => u.value);
        setForm((f) => ({
          ...f,
          university: known.includes(f.university) ? f.university : '',
          // A profile saved before the two-level field of study only has the specialty.
          fieldCategory:
            f.fieldCategory || !f.field
              ? f.fieldCategory
              : categoryOfSpecialty(o, f.field),
        }));
        setOptionsError(null);
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted)
          setOptionsError(e instanceof Error ? e.message : String(e));
      });
    return () => controller.abort();
  }, [attempt]);

  function set(key: keyof ProfileForm, value: string) {
    // A pass mark belongs to one grading system (60 means nothing on a 4.0 scale): start over.
    // A specialty belongs to one category: start over when the category changes.
    setForm((f) => ({
      ...f,
      [key]: value,
      ...(key === 'gradingSystem' ? { minPassGrade: '' } : {}),
      ...(key === 'fieldCategory' ? { field: '' } : {}),
    }));
    setJustSaved(false);
  }

  // The API validates and stores in one step: a profile it refuses never replaces the saved one.
  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveProfile(formToProfile(form));
      setJustSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  // Next: ask the API, and only look at what is wrong on THIS screen.
  async function next() {
    setSaving(true);
    setError(null);
    try {
      await validateProfile(formToProfile(form));
      setStep(step + 1);
    } catch (e) {
      if (e instanceof ValidationError) {
        const here = Object.entries(e.fields)
          .filter(([field]) => belongsTo(step, field))
          .flatMap(([, messages]) => messages);
        if (here.length === 0) setStep(step + 1);
        else setError(here.join(', '));
      } else {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setSaving(false);
    }
  }

  async function clearAll() {
    try {
      await clearProfile();
      setForm(EMPTY_FORM);
      setStep(0);
      setError(null);
      setJustSaved(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const answered = (Object.keys(form) as Array<keyof ProfileForm>).filter(
    (key) => form[key].trim() !== '',
  );

  return (
    <main className="flex flex-col gap-6">
      <PageHeader eyebrow="Intake · 5 short screens" title="Your profile">
        <p className="card-meta">
          Each question says whether it is required or optional. Tests and
          preferences are optional: leave out what you don&apos;t have yet, we
          never guess. Your answers are saved to your account.
        </p>
      </PageHeader>

      <ol className="step-indicator" aria-label="Screens">
        {STEPS.map((name, i) => (
          <li key={name} aria-current={i === step ? 'step' : undefined}>
            <button type="button" onClick={() => setStep(i)}>
              {i + 1}. {name}
            </button>
          </li>
        ))}
      </ol>

      <form
        className="section"
        onSubmit={(e) => {
          e.preventDefault();
          if (step === REVIEW) void save();
          else void next();
        }}
      >
        <h2>{STEPS[step]}</h2>
        {step === 0 && options && (
          <EducationStep form={form} set={set} options={options} />
        )}
        {step === 0 && !options && !optionsError && (
          <p aria-live="polite">Loading…</p>
        )}
        {step === 0 && optionsError && (
          <div role="alert" className="error">
            <p>Could not load the lists: {optionsError}</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)}>
              Retry
            </button>
          </div>
        )}
        {step === 1 && <GradesStep form={form} set={set} />}
        {step === 2 && <TestsStep form={form} set={set} />}
        {step === 3 && <PreferencesStep form={form} set={set} />}
        {step === REVIEW && (
          <>
            {answered.length === 0 ? (
              <p>Nothing answered yet.</p>
            ) : (
              <dl className="rows">
                {answered.map((key) => (
                  <div key={key}>
                    <dt>{LABELS[key]}</dt>
                    <dd>
                      {key === 'university' && options
                        ? (universityOptions(options).find(
                            (u) => u.value === form.university,
                          )?.label ?? form.university)
                        : optionLabel(key, form[key])}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <GermanGradeNote form={form} />
          </>
        )}

        {error && (
          <div role="alert" className="error">
            <p>
              {step === REVIEW ? 'Not saved: ' : 'Fix this to continue: '}
              {error}
            </p>
          </div>
        )}
        {justSaved && (
          <p role="status">
            Saved to your account. <Link to="/matches">See your matches</Link>
          </p>
        )}

        <div className="form-actions">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep(step - 1)}
          >
            Back
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {step === REVIEW ? (saving ? 'Saving…' : 'Save profile') : saving ? 'Checking…' : 'Next'}
          </button>
          <button type="button" onClick={() => void clearAll()}>
            Clear my profile
          </button>
        </div>
      </form>
    </main>
  );
}
