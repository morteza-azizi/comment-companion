import type { Candidate } from "../domain/opportunity";
import type { InsightKind, TastingTheme } from "../domain/tasting-lexicon";
import { hashString, reviewReference, type ConversationInput } from "../domain/wine-context";

// Writes comment text from a candidate. The only wine-specific material it
// uses is the reviewer's own quoted words, wine facts the page stated, and my
// own note. Sentence frames deliberately avoid tasting vocabulary, so a frame
// can never assert a characteristic the review did not state. Several frames
// exist per move so the quality gate can rotate away from a recently used one.

const q = (phrase: string): string => `“${phrase}”`;

const SINGLE_BY_THEME: Partial<Record<TastingTheme, (o: string) => string>> = {
  oak: (o) => `Did ${o} feel woven into the wine, or more like something sitting on top?`,
  finish: (o) => `Did ${o} change after the first few sips, or stay the same all the way through?`,
  aromatics: (o) => `Did ${o} come through on the nose, the palate, or both?`,
  fruit: (o) => `Did ${o} come through on the nose, the palate, or both?`,
  tannin: (o) => `Did ${o} change as the glass sat, or stay the same?`,
  acidity: (o) => `Was ${o} there from the first sip, or did it show up later?`,
  body: (o) => `Did ${o} change with time in the glass, or stay put?`,
  sweetness: (o) => `Was ${o} obvious straight away, or did it only show up later?`,
};

const SINGLE_GENERIC: ((o: string) => string)[] = [
  (o) => `Did ${o} hit you right away, or did it build over the glass?`,
  (o) => `Was ${o} the first thing you noticed, or did something else come first?`,
  (o) => `What made ${o} stand out for you in this one?`,
];

function ensureSentence(text: string): string {
  const trimmed = text.replace(/\s+/g, " ").trim();
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function insightFrames(kind: InsightKind, p: string, vintage?: number): string[] {
  switch (kind) {
    case "pairing":
      return [
        `You mention ${p}. What made that combination work, or not work?`,
        `What stood out to you about ${p}?`,
        `Did ${p} change how you saw the wine, or would it read the same on its own?`,
      ];
    case "value":
      return [
        `You say ${p}. What were you comparing it against?`,
        `When you say ${p}, what would you usually pick instead?`,
        `Did ${p} come from the price alone, or from how it drank?`,
      ];
    case "aging":
      return [
        `Useful detail on timing: ${p}. That helps anyone deciding when to open this wine.`,
        vintage !== undefined
          ? `Good to see ${p} spelled out. Do you think the ${vintage} vintage is behind it, or was it more about how the bottle was kept?`
          : `Good to see ${p} spelled out. Do you think it comes from the vintage, or from how the bottle was kept?`,
        `${p} is a helpful pointer. How long would you give it?`,
      ];
    case "serving":
      return [
        `Helpful practical detail: ${p}. Worth knowing before opening a bottle.`,
        `${p} is a useful tip. Did you work that out by trial and error, or follow someone's advice?`,
        `Noting ${p}. What changed once you did that?`,
      ];
    case "style":
      return [
        `You mention ${p}. Is that a style you look for, or did this one surprise you?`,
        `Useful to see ${p} noted. Did it change what you expected from the wine?`,
        `${p} is worth knowing here. How did it show in the glass?`,
      ];
    case "preference":
      return [
        `You say ${p}. What would a wine need to do to land differently for you?`,
        `When you say ${p}, what do you reach for instead?`,
        `Given ${p}, what would the ideal version look like for you?`,
      ];
    case "occasion":
      return [
        `${p} sounds like a good way to meet this one. What else was open, and how did this compare?`,
        `Did ${p} shape how it came across, or would it impress you anywhere?`,
        `Nice setting: ${p}. Would you order it again, or was it more about the moment?`,
      ];
    case "first-time":
      return [
        `${p}, nice. What will you try next to compare it with?`,
        `Since it was ${p}: did it match what you expected going in?`,
        `${p} is a good place to start. What made you pick this one?`,
      ];
    case "comparison":
      if (/^.?not\b/i.test(p)) {
        return [
          `${p}, interesting. What was the main difference between the two for you?`,
          `${p}: what did the other one have that this one lacked?`,
        ];
      }
      if (/\bone of the (?:better|best)\b/i.test(p)) {
        return [
          `${p}: which ones would you put above it?`,
          `${p} says a lot. What would you compare it with next?`,
        ];
      }
      if (/\b(?:19|20)?\d{2}\b/.test(p) && /\b(?:rivals?|better than|as good as|on par with|up there with|compared)\b/i.test(p)) {
        return [
          `${p} is quite a claim. What set this year apart from those for you?`,
          `Interesting that you put it next to ${p}. Which of those years would you open first today?`,
        ];
      }
      return [
        `You say ${p}. What was it that made you think of that?`,
        `Thinking about ${p}: where did the wine differ most from that for you?`,
        `${p} is an interesting comparison. Which part of the wine pulled you there?`,
      ];
  }
}

function variantsFor(candidate: Candidate, input: ConversationInput): string[] {
  const focus = candidate.focus;
  switch (focus.kind) {
    case "contrast": {
      const a = q(focus.first.phrase);
      const b = q(focus.second.phrase);
      return [
        `You mention both ${a} and ${b}. Which one stood out more to you?`,
        `Interesting that ${a} and ${b} show up in the same note. Did they feel like they worked together or pulled against each other?`,
        `I'm curious how ${a} sat alongside ${b}. Did one of them lead?`,
      ];
    }
    case "balance": {
      const a = q(focus.first.phrase);
      const b = q(focus.second.phrase);
      return [
        `You mention ${a} and ${b}. How did the two play off each other for you?`,
        `With ${a} and ${b} both in the picture, which one did you notice first?`,
        `Did ${a} and ${b} arrive together, or did one come before the other?`,
      ];
    }
    case "hedge": {
      const o = q(focus.observation.phrase);
      return [
        `What made you a little unsure about ${o}? Was it hard to pin down, or did it change as the glass went on?`,
        `You sound not quite sure about ${o}. Would you want to try it again to decide, or did you settle on a view?`,
        `${o} sounds like it was hard to call. What would settle it for you?`,
      ];
    }
    case "single": {
      const o = q(focus.observation.phrase);
      const specific = SINGLE_BY_THEME[focus.observation.theme];
      return [...(specific ? [specific(o)] : []), ...SINGLE_GENERIC.map((frame) => frame(o))];
    }
    case "tags": {
      const [a, b, c] = focus.tags.map(q);
      return [
        `Out of ${a}, ${b} and ${c}, which one came through most for you?`,
        `${a}, ${b}, ${c}: which of those led, and which stayed in the background?`,
      ];
    }
    case "rating-gap": {
      const o = q(focus.observation.phrase);
      const direction = focus.reviewerRating < focus.average ? "below" : "above";
      const r = focus.reviewerRating.toFixed(1);
      const a = focus.average.toFixed(1);
      return [
        `You scored it ${r}, well ${direction} the ${a} average, and mention ${o}. Was that the main reason?`,
        `Your ${r} is quite far from the ${a} average. Was ${o} the deciding factor?`,
      ];
    }
    case "insight":
    case "comparison":
      return insightFrames(focus.insight.kind, q(focus.insight.phrase), input.wine.vintage);
    case "my-note": {
      const o = q(focus.observation.phrase);
      const note = ensureSentence(input.myNote ?? "");
      if (!input.myNote?.trim()) return [];
      switch (focus.relation) {
        case "differ":
          return [
            `A different take on ${o}, in case it's useful: ${note}`,
            `That's a fair reading of ${o}. Mine went another way: ${note} Curious what you think.`,
          ];
        case "parallel":
          return [
            `Reading ${o}, here is how it landed for me: ${note} How does that compare with what you noticed?`,
            `${o} is interesting next to my own impression: ${note}`,
          ];
        case "agree":
          return [`On ${o}: ${note}`, `${o} caught my eye. ${note} Did you notice the same?`];
        case "unrelated":
          return [`Your note on ${o} got me thinking. ${note}`, `On ${o}: ${note}`];
      }
    }
  }
}

// ---- remarks: a friendly reaction, no question ---------------------------
// Same rule as the questions: only the reviewer's quoted words carry wine
// detail, so a remark can never assert something the review did not say.

function remarkInsight(kind: InsightKind, p: string): string[] {
  switch (kind) {
    case "pairing":
      return [`${p}, that's a pairing worth remembering.`, `Good tip: ${p}.`];
    case "value":
      return [`${p}, good to know before buying.`, `Thanks for the note on value: ${p}.`];
    case "aging":
      return [`${p} is a useful pointer for anyone holding a bottle.`, `Good to have ${p} spelled out.`];
    case "serving":
      return [`${p} is a handy tip, thanks.`, `Noted: ${p}.`];
    case "style":
      return [`${p} is worth knowing about this one.`, `Good to see ${p} mentioned.`];
    case "preference":
      return [`Fair point: ${p}.`, `Honest take: ${p}.`];
    case "comparison":
      if (/^.?not\b/i.test(p)) return [`${p}, that's a useful comparison.`];
      return [`${p} is quite a compliment.`, `${p}, that says a lot.`];
    case "occasion":
      return [`${p} sounds like a great way to meet this one.`, `${p}, what a setting.`];
    case "first-time":
      return [`${p}, what a place to start!`, `${p}, good choice for a first one.`];
  }
}

function remarksFor(candidate: Candidate): string[] {
  const focus = candidate.focus;
  switch (focus.kind) {
    case "contrast":
      return [
        `Interesting mix of ${q(focus.first.phrase)} and ${q(focus.second.phrase)} in your note.`,
        `${q(focus.first.phrase)} against ${q(focus.second.phrase)} makes it sound like a wine with some tension.`,
      ];
    case "balance":
      return [
        `${q(focus.first.phrase)} together with ${q(focus.second.phrase)} sounds like a lovely combination.`,
        `${q(focus.first.phrase)} and ${q(focus.second.phrase)} in one glass, nice combination.`,
      ];
    case "hedge":
      return [`${q(focus.observation.phrase)} sounds hard to pin down, which is half the fun.`];
    case "single":
      return [
        `${q(focus.observation.phrase)} is a nice detail to pick out.`,
        `Good call on ${q(focus.observation.phrase)}, that's the kind of detail that helps.`,
      ];
    case "tags": {
      const [a, b, c] = focus.tags.map(q);
      return [`${a}, ${b} and ${c}, quite a line-up.`, `${a}, ${b} and ${c} sounds like plenty going on in the glass.`];
    }
    case "rating-gap":
      return [
        `Your ${focus.reviewerRating.toFixed(1)} next to a ${focus.average.toFixed(1)} average makes this note extra useful, especially with ${q(focus.observation.phrase)} in it.`,
      ];
    case "insight":
    case "comparison":
      return remarkInsight(focus.insight.kind, q(focus.insight.phrase));
    case "my-note":
      return [];
  }
}

/** A short follow-up question to put after a remark. */
function shortQuestionsFor(candidate: Candidate): string[] {
  const focus = candidate.focus;
  switch (focus.kind) {
    case "contrast":
      return ["Which side won in the end?", "Did one of them take over later?"];
    case "balance":
    case "tags":
      return ["Which one led for you?", "Which one stayed with you longest?"];
    case "hedge":
      return ["Would you open another to decide?"];
    case "single":
      return ["Did it build over the glass?", "Was it there from the first sip?"];
    case "rating-gap":
      return ["What tipped it for you?"];
    case "my-note":
      return [];
    case "insight":
    case "comparison":
      switch (focus.insight.kind) {
        case "pairing":
          return ["Would you pair it the same way again?"];
        case "value":
          return ["Would you buy it again at that price?"];
        case "aging":
          return ["How long would you give it?"];
        case "serving":
          return ["Did it keep getting better after that?"];
        case "style":
          return ["Is that a style you look for?"];
        case "preference":
          return ["What would you pick instead?"];
        case "comparison":
          return /\b(?:19|20)?\d{2}\b/.test(focus.insight.phrase)
            ? ["Which of those years would you open first?"]
            : ["What made you think of it?"];
        case "occasion":
          return ["Would you order it again?"];
        case "first-time":
          return ["What's next on your list?"];
      }
  }
}

/**
 * How a comment is put together:
 *   remark    a friendly reaction, no question
 *   mix       a reaction plus one short question (default)
 *   question  a single specific question (the original behaviour)
 */
export type Tone = "remark" | "mix" | "question";

export const TONE_LABEL: Record<Tone, string> = {
  remark: "Remark",
  mix: "Remark + question",
  question: "Question",
};

export interface WriteOptions {
  tone?: Tone;
  /** An opening line built from a page fact (see page-facts.ts). */
  opener?: string;
}

function rotate<T>(items: readonly T[], start: number): T[] {
  return items.map((_, index) => items[(start + index) % items.length] as T);
}

/**
 * All wording options for a candidate, in a deterministic order that starts
 * at a different frame for different reviews.
 */
export function writeVariants(candidate: Candidate, input: ConversationInput, options: WriteOptions = {}): string[] {
  const tone = options.tone ?? "question";
  const seed = Number.parseInt(hashString(`${reviewReference(input)}|${candidate.id}`), 36);
  const lead = options.opener ? `${options.opener} ` : "";

  // My own note is already a statement: it is used as it is in every tone.
  const questions = variantsFor(candidate, input);
  const remarks = remarksFor(candidate);
  if (candidate.focus.kind === "my-note" || remarks.length === 0 || tone === "question") {
    if (questions.length === 0) return [];
    return rotate(questions, seed % questions.length).map((text) => `${lead}${text}`);
  }

  const orderedRemarks = rotate(remarks, seed % remarks.length);
  if (tone === "remark") return orderedRemarks.map((text) => `${lead}${text}`);

  const follow = shortQuestionsFor(candidate);
  if (follow.length === 0) return orderedRemarks.map((text) => `${lead}${text}`);
  const orderedFollow = rotate(follow, seed % follow.length);
  return orderedRemarks.flatMap((remark, i) =>
    orderedFollow.map((_, j) => `${lead}${remark} ${orderedFollow[(i + j) % orderedFollow.length] as string}`),
  );
}
