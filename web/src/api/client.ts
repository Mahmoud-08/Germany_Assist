const API_URL = import.meta.env.VITE_API_URL;

export interface HealthResponse {
  status: string;
}

export async function getHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_URL}/health`);
  if (!response.ok) {
    throw new Error(`Health check failed: ${response.status}`);
  }
  return response.json();
}

// These types mirror `listSelect` in api/src/programs/programs.service.ts.
// If the API changes what a list card gets, change them together.
export type VerificationStatus = 'unverified' | 'verified';

export interface ProgramListItem {
  id: string;
  name: string;
  degreeType: string;
  areaOfStudy: string | null;
  category: string | null;
  specialties: string[];
  teachingLanguages: string[];
  studyModes: string[];
  startTerms: string[];
  durationSemesters: number | null;
  verificationStatus: VerificationStatus;
  university: { id: string; name: string; city: string; type: string };
  // Only confirmed admission tests (status yes) come back, so any entry means "has a test".
  requirements: Array<{ value: { kind?: string } | null }>;
}

export interface ProgramsPage {
  data: ProgramListItem[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

// The filters the API accepts on GET /programs. Empty ones are left out of the URL.
// Arrays are repeatable parameters: several values of one filter mean "any of them".
export interface ProgramFilters {
  category?: string;
  specialty?: string[];
  language?: string;
  intake?: string[];
  type?: string;
  q?: string;
  sort?: string;
  page?: number;
}

export interface FilterOption {
  value: string;
  count: number;
}

export interface FilterOptions {
  categories: Array<FilterOption & { specialties: FilterOption[] }>;
  types: FilterOption[];
}

async function readError(response: Response): Promise<Error> {
  // Nest sends { message: string | string[] } on a 400. Show it as readable text.
  const body = await response.json().catch(() => null);
  const message = Array.isArray(body?.message)
    ? body.message.join(', ')
    : body?.message;
  return new Error(message ?? `Request failed: ${response.status}`);
}

export async function getFilterOptions(
  signal?: AbortSignal,
): Promise<FilterOptions> {
  const response = await fetch(`${API_URL}/programs/filters`, { signal });
  if (!response.ok) throw await readError(response);
  return response.json();
}

export async function getPrograms(
  filters: ProgramFilters,
  signal?: AbortSignal,
): Promise<ProgramsPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (Array.isArray(value)) {
      // repeated parameter: ?intake=winter&intake=summer
      for (const item of value) params.append(key, item);
    } else if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }
  const response = await fetch(`${API_URL}/programs?${params}`, { signal });
  if (!response.ok) throw await readError(response);
  return response.json();
}