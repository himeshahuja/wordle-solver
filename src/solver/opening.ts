import type { Ranked } from './solver';

// The best first guesses, before any colours are known. Every game starts from
// the same position, so this ranking (every allowed word scored against every
// answer, 30 million comparisons) is worked out once, not on each visit.
// tests/solver.test.ts checks it against a fresh ranking and prints the new
// table if the solver changes.
export const OPENING: Ranked[] = [
  {"word":"soare","bits":5.885203,"candidate":false,"cost":4.643925},
  {"word":"roate","bits":5.884856,"candidate":false,"cost":4.644098},
  {"word":"raise","bits":5.878303,"candidate":true,"cost":4.646942},
  {"word":"reast","bits":5.867738,"candidate":false,"cost":4.652657},
  {"word":"raile","bits":5.865154,"candidate":false,"cost":4.653949},
  {"word":"slate","bits":5.855819,"candidate":true,"cost":4.658184},
  {"word":"crate","bits":5.835216,"candidate":true,"cost":4.668485},
  {"word":"salet","bits":5.836023,"candidate":false,"cost":4.668515},
  {"word":"irate","bits":5.832799,"candidate":true,"cost":4.669694},
  {"word":"trace","bits":5.830429,"candidate":true,"cost":4.670879},
  {"word":"arise","bits":5.821023,"candidate":true,"cost":4.675581},
  {"word":"orate","bits":5.818944,"candidate":false,"cost":4.677054},
];
