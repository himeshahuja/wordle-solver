import type { Row } from './solver';

// Messages between the page and the worker; replies carry the request's id.
export type Request =
  | { id: number; type: 'rank'; cands: Int32Array; top?: number }
  | { id: number; type: 'bench'; first: string };

export interface BenchResult { hist: number[]; mean: number; hardest: { word: string; path: string[] }[]; ms: number }

export type Reply =
  | { id: number; type: 'rank'; rows: Row[] }
  | { id: number; type: 'progress'; p: number }
  | ({ id: number; type: 'bench' } & BenchResult);
