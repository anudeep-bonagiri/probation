// One checked item, as the page gets it.
import type { Answer, Difference, Fact, Question, Source } from "../agent/types.ts";
export interface Shown {
  id: string; title: string; text: string; price?: string; listed?: string; answer: Answer; rule: string; lookFor?: string; limit?: string;
  facts: Fact[]; differences: Difference[]; dispute?: { between: "models" | "code"; examiner: string; doubter: string };
  /** The agencies it looked in, and what it needs to know before it can decide. */
  sources: Source[]; ask?: Question;
  recall?: { id: string; source: Source; name: string; headline: string; date: string; url: string; text: string; hazard: string; remedy: string; advice: string; photo?: string; photoCaption?: string };
  steps: { step: string; reused: boolean; turn: number; ms: number; note: string; looked?: { tool: string; asked: string }[] }[];
}
