// The shapes every part passes to the next one.

import type { Lots } from "./units.ts";

/** Who published the recall. cpsc: consumer products. nhtsa: car seats, tires and vehicle equipment. fda: food, supplements and medicine sold without a prescription. */
export type Source = "cpsc" | "nhtsa" | "fda";
export type Kind = "seat" | "tire" | "equipment" | "food" | "drug";

/** One US recall, as the reader keeps it. Every string is copied from the agency's feed, never reworded. */
export interface Recall {
  id: string;
  /** Left out for the CPSC. */
  source?: Exclude<Source, "cpsc">;
  kind?: Kind;
  /** One FDA event can hold a hundred products, each with its own number. This ties them together. */
  event?: string;
  /** Dates of manufacture from the feed's own fields, for each model that has them. */
  made?: { model: string; from: string; to: string }[];
  /** The model or part numbers the notice lists, and the tire sizes. */
  numbers?: string[];
  sizes?: string[];
  /** True when the notice says its own list is not complete: "refer to the recall report for the models". */
  partial?: boolean;
  /** FDA only: the lots and dates its code line names. */
  lots?: Lots;
  date: string;
  url: string;
  title: string;
  /** The product name the agency gives. */
  name: string;
  text: string;
  /** "from March 2022 through November 2022", "for about $30". Store names are left out. */
  sold: string;
  price: string;
  hazard: string;
  /** "Refund", "Repair", "Replace". */
  remedy: string;
  /** What the notice tells owners to do. */
  advice: string;
  /** Model, item, batch, date and serial codes found in the text. Each one appears in `text` word for word. */
  codes: string[];
  upcs: string[];
  colors: string[];
  /** True when the text limits the recall to some batches, dates, serials or versions. */
  someUnitsOnly: boolean;
  /** The sentences that say which units, word for word. Empty when there is no limit. */
  limits: string[];
  /** True when the notice says in words that it covers all of them, and nothing in it limits that. */
  saysAll: boolean;
  photo?: string;
  photoCaption?: string;
}

/** One thing for sale. */
export interface Listing {
  id: string;
  title: string;
  brand: string;
  text: string;
  codes: string[];
  price?: string;
  listed?: string;
  photo?: string;
}

export interface Candidate {
  recall: Recall;
  score: number;
  /** Words or codes the listing and the recall share, rarest first. */
  shared: string[];
}

/** What a person read off the item in their hand, in their own words. */
export interface Told { made?: string; lot?: string; best?: string; model?: string; size?: string }
/** The one fact that is missing, and the question that gets it. */
export interface Question { fact: keyof Told; words: string; misread?: boolean }

/** The last four are about the one unit in hand, not the product. Only code gives them. */
export type FactKind = "brand" | "name" | "code" | "look" | "made" | "lot" | "best" | "size";

/** A claimed match, with the words it rests on from each side. */
export interface Fact {
  kind: FactKind;
  listing_words: string;
  recall_words: string;
}

export type DifferenceKind = "brand" | "product" | "model" | "version" | "size" | "color" | "part" | "made" | "lot" | "best";

export interface Difference {
  kind: DifferenceKind;
  listing_words: string;
  recall_words: string;
  why: string;
}

export interface Examined {
  /** The number of the recall about this same product, or "" for none. */
  recall: string;
  /** One sentence, in the examiner's words. Shown on the page when the doubter disagrees. */
  why: string;
  facts: Fact[];
  covers: "every_unit" | "some_units";
  look_for: string;
  /** What it chose to look at beyond the five it was given. */
  looked?: { tool: string; asked: string }[];
}

/** What the planner decided about one listing. */
export interface Planned {
  /** In a few words, what the item is. */
  what: string;
  /** What the listing says is printed on this very item, copied word for word. Code checks that the words are there and reads them. */
  label: Told;
  also: Exclude<Source, "cpsc">[];
}

export interface Doubted {
  same_product: "yes" | "no" | "cannot_tell";
  why: string;
  differences: Difference[];
  look_for: string;
}

export type Answer = "pull" | "check" | "none" | "person";

export interface Verdict {
  answer: Answer;
  recallId?: string;
  /** Facts that code found word for word on both sides. */
  facts: Fact[];
  /** Differences that code found word for word on both sides. */
  differences: Difference[];
  /** The words on the label to look for, copied from the recall. */
  lookFor?: string;
  /** The sentence that limits the recall, copied from it: "2105 or earlier". */
  limit?: string;
  /** One plain sentence: which rule decided it. */
  rule: string;
  /** What the agent needs from a person before it can decide. */
  ask?: Question;
  /** The examiner's own sentence when it named no recall. */
  said?: string;
  /** Set when it was argued over. "models": one said the same product, the other a different one. "code": the examiner passed it over and code objected. */
  dispute?: { between: "models" | "code"; examiner: string; doubter: string };
}
