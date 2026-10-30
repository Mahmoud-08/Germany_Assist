import { useEffect, useState } from 'react';
import { convertGrade, type GermanGrade } from '../../api/client';
import { formToProfile, type ProfileForm } from '../../lib/profile';

// Shows the grade on the German scale under the grade question and on the review screen. The
// API does the maths (the web never copies the formula or the pass marks); this only asks and
// explains. While the answers are missing or wrong it shows nothing: the form already reports
// those, and a half-typed grade must not flash errors.
//
// The answer is kept together with the question it belongs to (`key`), so an old answer is never
// shown for a newer grade while the new request is still on its way.
export function GermanGradeNote({ form }: { form: ProfileForm }) {
  const { gradingSystem, gpa, minPassGrade } = formToProfile(form);
  // A German grade needs no conversion, and without the pass mark the API cannot convert yet:
  // in both cases there is nothing to show.
  const key =
    gradingSystem === undefined ||
    gradingSystem === 'german' ||
    gpa === undefined ||
    minPassGrade === undefined
      ? null
      : JSON.stringify([gradingSystem, gpa, minPassGrade]);
  const [answer, setAnswer] = useState<{ key: string; result: GermanGrade } | null>(null);

  useEffect(() => {
    if (key === null || gradingSystem === undefined || gpa === undefined) return;
    const controller = new AbortController();
    convertGrade({ gradingSystem, gpa, minPassGrade }, controller.signal)
      .then((result) => setAnswer({ key, result }))
      // A 400 (grade out of range) is the form's job to explain; an abort is a newer request.
      .catch(() => undefined);
    return () => controller.abort();
  }, [key, gradingSystem, gpa, minPassGrade]);

  if (key === null || answer?.key !== key) return null;
  const { result } = answer;

  return (
    <div className="card-meta" role="status" aria-live="polite">
      {result.germanGrade === null ? (
        <p>{result.reason}</p>
      ) : (
        <>
          <p>
            <strong>About {result.germanGrade.toFixed(1)}</strong> on the German
            scale (1.0 is best, 4.0 is the lowest pass).
          </p>
          <p>Calculated with your lowest passing mark of {result.nmin}.</p>
        </>
      )}
      <p>
        This is an estimate with the modified Bavarian formula. Every German
        university decides for itself how it converts your grade, and may round
        differently or use its own table.
      </p>
    </div>
  );
}
