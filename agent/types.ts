// The shapes every part passes to the next one.

/** One US recall, as the reader keeps it. Every string is copied from the CPSC feed, never reworded. */
export interface Recall {
  id: string;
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

export type FactKind = "brand" | "name" | "code" | "look";

/** A claimed match, with the words it rests on from each side. */
export interface Fact {
  kind: FactKind;
  listing_words: string;
  recall_words: string;
}

export type DifferenceKind = "brand" | "product" | "model" | "version" | "size" | "color" | "part";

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
  /** The examiner's own sentence when it named no recall. */
  said?: string;
  /** Set when it was argued over. "models": one said the same product, the other a different one. "code": the examiner passed it over and code objected. */
  dispute?: { between: "models" | "code"; examiner: string; doubter: string };
}
