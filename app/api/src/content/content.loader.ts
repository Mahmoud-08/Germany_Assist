// Reads app/api/content/*.yaml and validates it. No database here, so it is easy to test.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import {
  checkContent,
  Content,
  documentsFileSchema,
  stepsFileSchema,
  universitiesFileSchema,
} from './content.schema';

function parseFile<T extends z.ZodType>(
  file: string,
  text: string,
  schema: T,
): z.infer<T> {
  const result = schema.safeParse(parse(text));
  if (!result.success) {
    const lines = result.error.issues.map(
      (i) => `${file}: ${i.path.join('.') || '(top level)'}: ${i.message}`,
    );
    throw new Error(`Invalid content:\n${lines.join('\n')}`);
  }
  return result.data;
}

export function parseContent(
  stepsText: string,
  documentsText: string,
  universitiesText = 'universities: []', // optional so tests about steps need not carry a list
): Content {
  const { steps } = parseFile('steps.yaml', stepsText, stepsFileSchema);
  const { documents } = parseFile(
    'documents.yaml',
    documentsText,
    documentsFileSchema,
  );
  const { universities } = parseFile(
    'universities.yaml',
    universitiesText,
    universitiesFileSchema,
  );
  const content = { steps, documents, universities };

  const problems = checkContent(content);
  if (problems.length > 0) {
    throw new Error(`Invalid content:\n${problems.join('\n')}`);
  }
  return content;
}

// `dir` is app/api/content when run from the api/ folder (npm scripts always are).
export function loadContent(dir = join(process.cwd(), 'content')): Content {
  return parseContent(
    readFileSync(join(dir, 'steps.yaml'), 'utf8'),
    readFileSync(join(dir, 'documents.yaml'), 'utf8'),
    readFileSync(join(dir, 'universities.yaml'), 'utf8'),
  );
}

// The same content for the whole app: read and checked once, on first use. The validation rules
// of the profile (static classes, no injection) and the checklist module share it.
let cached: Content | undefined;
export function getContent(): Content {
  return (cached ??= loadContent());
}
