// One checked item, as the page gets it.
import type { Answer, Difference, Fact } from "../agent/types.ts";
export interface Shown {
  id: string; title: string; text: string; price?: string; listed?: string; answer: Answer; rule: string; lookFor?: string;
  facts: Fact[]; differences: Difference[];
  recall?: { id: string; name: string; date: string; url: string; text: string; hazard: string; remedy: string; photo?: string; photoCaption?: string };
  steps: { step: string; reused: boolean; turn: number; ms: number; usd: number; note: string }[];
}
