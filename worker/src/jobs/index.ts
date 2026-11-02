import { heartbeat } from './heartbeat.js';
import type { JobDefinition } from './types.js';

// Every job the worker knows. GM-30 adds `fetchPage` here.
export const jobs: JobDefinition[] = [heartbeat];
