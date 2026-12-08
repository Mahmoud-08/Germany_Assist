import type { ReactNode } from 'react';
import type { ProfileOptions } from '../../api/client';
import type { ProfileForm } from '../../lib/profile';
import { INTAKE_OPTIONS, LANGUAGE_OPTIONS } from '../filterOptions';
import { GermanGradeNote } from './GermanGradeNote';
import {
  CEFR_OPTIONS,
  ENGLISH_TESTS,
  GERMAN_TESTS,
  GRADING_OPTIONS,
  GRADUATION_OPTIONS,
  GRE_OPTIONS,
  LABELS,
  MOI_OPTIONS,
  type Option,
  specialtiesOf,
  universityOptions,
} from './profileOptions';

// The four question screens of the intake form. Each one gets the whole form and a `set`
// function, and only touches its own fields. Every question can be left empty: "I don't know
// yet" is a valid answer, and an empty field is sent as nothing, never as a guess.
export interface StepProps {
  form: ProfileForm;
  set: (key: keyof ProfileForm, value: string) => void;
}

function TextField({
  name,
  form,
  set,
  placeholder,
  type = 'text',
  disabled,
  required,
}: StepProps & {
  name: keyof ProfileForm;
  placeholder?: string;
  type?: 'text' | 'number' | 'date';
  disabled?: boolean;
  required?: boolean;
}) {
  return (
    <label>
      {LABELS[name]}
      <span className="hint">{required ? ' (required)' : ' (optional)'}</span>
      <input
        required={required}
        type={type}
        value={form[name]}
        placeholder={placeholder}
        maxLength={type === 'text' ? 100 : undefined}
        step={type === 'number' ? 'any' : undefined}
        disabled={disabled}
        onChange={(e) => set(name, e.target.value)}
      />
    </label>
  );
}

function SelectField({
  name,
  options,
  form,
  set,
  required,
  disabled,
}: StepProps & {
  name: keyof ProfileForm;
  options: Option[];
  required?: boolean;
  disabled?: boolean;
}) {
  return (
    <label>
      {LABELS[name]}
      <span className="hint">{required ? ' (required)' : ' (optional)'}</span>
      <select
        required={required}
        disabled={disabled}
        value={form[name]}
        onChange={(e) => set(name, e.target.value)}
      >
        <option value="">{required ? 'Choose…' : 'Not answered'}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Fields({ children }: { children: ReactNode }) {
  return <div className="filters">{children}</div>;
}

const toOptions = (values: string[]): Option[] =>
  values.map((value) => ({ value, label: value }));

export function EducationStep({
  options,
  ...props
}: StepProps & { options: ProfileOptions }) {
  return (
    <Fields>
      <SelectField
        name="degree"
        options={toOptions(options.degrees)}
        required
        {...props}
      />
      <SelectField
        name="fieldCategory"
        options={toOptions(options.fieldCategories)}
        required
        {...props}
      />
      {/* The specialties depend on the category; "Other" has none, so the box stays off. */}
      <SelectField
        name="field"
        options={toOptions(specialtiesOf(options, props.form.fieldCategory))}
        disabled={specialtiesOf(options, props.form.fieldCategory).length === 0}
        {...props}
      />
      <SelectField
        name="university"
        options={universityOptions(options)}
        required
        {...props}
      />
      <SelectField
        name="graduationStatus"
        required
        options={GRADUATION_OPTIONS}
        {...props}
      />
      <TextField name="graduationDate" type="date" {...props} />
    </Fields>
  );
}

export function GradesStep(props: StepProps) {
  return (
    <>
      <Fields>
        <SelectField
          name="gradingSystem"
          options={GRADING_OPTIONS}
          required
          {...props}
        />
        {/* The grade only makes sense once we know how it is written. */}
        <TextField
          name="gpa"
          type="number"
          required
          disabled={props.form.gradingSystem === ''}
          {...props}
        />
        {/* Required: faculties pass at different marks, so there is no safe default. A German grade has a fixed pass mark, so nothing to ask. */}
        {props.form.gradingSystem !== 'german' && (
          <TextField
            name="minPassGrade"
            type="number"
            required
            disabled={props.form.gradingSystem === ''}
            {...props}
          />
        )}
      </Fields>
      <GermanGradeNote form={props.form} />
    </>
  );
}

export function TestsStep(props: StepProps) {
  const { form } = props;
  return (
    <>
      <h3>English</h3>
      <Fields>
        <SelectField name="englishTest" options={ENGLISH_TESTS} {...props} />
        <TextField
          name="englishScore"
          type="number"
          disabled={form.englishTest === ''}
          {...props}
        />
        <SelectField
          name="englishCefr"
          options={CEFR_OPTIONS}
          {...props}
        />
        <SelectField name="taughtInEnglish" options={MOI_OPTIONS} {...props} />
      </Fields>
      <p className="card-meta">
        Some programs accept a letter from your university (medium of
        instruction, MOI) instead of an English test, but only if your bachelor
        was taught in English. If it was taught in Arabic, you need an English
        test anyway.
      </p>
      <h3>German</h3>
      <Fields>
        <SelectField name="germanTest" options={GERMAN_TESTS} {...props} />
        <TextField
          name="germanScore"
          type="number"
          disabled={form.germanTest === ''}
          {...props}
        />
        <SelectField name="germanCefr" options={CEFR_OPTIONS} {...props} />
      </Fields>
      <h3>GRE</h3>
      <Fields>
        <SelectField name="greStatus" options={GRE_OPTIONS} {...props} />
      </Fields>
      <p className="card-meta">
        Give the score, the level, or both. Goethe and telc have a level only.
        Pick a test first, then fill the score. The server checks the score
        against that test&apos;s scale when you save.
      </p>
    </>
  );
}

export function PreferencesStep(props: StepProps) {
  return (
    <Fields>
      <SelectField name="targetIntake" options={INTAKE_OPTIONS} {...props} />
      <SelectField
        name="languageOfInstruction"
        options={LANGUAGE_OPTIONS}
        {...props}
      />
    </Fields>
  );
}
