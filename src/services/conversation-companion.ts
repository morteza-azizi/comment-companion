import { assessRepetition, recentUses, type PastUse, type Repetition } from "../domain/angle-fingerprint";
import { decideOpportunity, type Candidate, type Recommendation } from "../domain/opportunity";
import { checkQuality } from "../domain/quality-gate";
import { analyzeReview, type ReviewAnalysis } from "../domain/review-analysis";
import { hashString, reviewReference, type ConversationInput } from "../domain/wine-context";
import { closerFor, FACT_ORDER, pageFacts, type FactId, type PageFact } from "../domain/page-facts";
import { writeVariants, type Tone } from "./comment-writer";

// The whole decision pipeline, as one pure function:
//   analysis -> opportunity decision -> (skip | pick an angle) ->
//   write one comment -> quality gate -> repetition check.
// It never posts anything and never touches the page.

export interface Suggestion {
  reference: string;
  recommendation: Recommendation;
  /** Why this recommendation, in plain words. */
  reason: string;
  /** Present only when recommendation is a comment type. */
  comment?: string;
  candidate?: Candidate;
  repetition: Repetition;
  analysis: ReviewAnalysis;
  /** How many other angles from this review could still be tried. */
  anglesLeft: number;
  /** Facts the page shows that could open the comment. */
  facts: PageFact[];
  /** The fact the comment opens with, if any. */
  factId?: FactId;
  tone: Tone;
}

export interface SuggestOptions {
  /** Comments I have actually used, for repetition checks. */
  uses?: readonly PastUse[];
  /** Angles already shown for this review ("try a different angle"). */
  skipIds?: readonly string[];
  now?: number;
  /** Default "mix": a friendly remark plus one short question. */
  tone?: Tone;
  /** Which page fact to open with. Undefined picks one; "none" uses none. */
  fact?: FactId | "none";
}

/**
 * The fact to open with: the one asked for, or one of the strongest that fit,
 * varied per review so consecutive comments don't all open the same way.
 */
function chooseFact(
  facts: PageFact[],
  tone: Tone,
  wanted: FactId | "none" | undefined,
  reference: string,
): PageFact | undefined {
  if (wanted === "none") return undefined;
  if (wanted) return facts.find((fact) => fact.id === wanted);
  // A bare question stays bare unless a fact is picked on purpose.
  if (tone === "question") return undefined;
  const ranked = FACT_ORDER.map((id) => facts.find((item) => item.id === id)).filter(
    (fact): fact is PageFact => Boolean(fact),
  );
  const top: (PageFact | undefined)[] = ranked.slice(0, 3);
  if (top.length === 0) return undefined;
  // Region and grape alone are weak openers: sometimes go without one.
  if (!top.some((fact) => fact && ["price", "ratings", "vintage"].includes(fact.id))) top.push(undefined);
  return top[Number.parseInt(hashString(reference), 36) % top.length];
}

export function suggest(input: ConversationInput, options: SuggestOptions = {}): Suggestion {
  const reference = reviewReference(input);
  const analysis = analyzeReview(input.review, input.wine);
  const decision = decideOpportunity(input, analysis);
  const tone = options.tone ?? "mix";
  const facts = pageFacts(input, analysis);
  const fact = chooseFact(facts, tone, options.fact, reference);
  const base = { reference, analysis, repetition: "NEW" as Repetition, anglesLeft: 0, facts, tone };
  const closer = tone === "question" ? "" : ` ${closerFor(analysis.text)}`;

  if (decision.candidates.length === 0) {
    return { ...base, recommendation: decision.recommendation, reason: decision.reason };
  }

  const skip = new Set(options.skipIds ?? []);
  const remaining = decision.candidates.filter((candidate) => !skip.has(candidate.id));
  if (remaining.length === 0) {
    return {
      ...base,
      recommendation: "SKIP",
      reason: "There are no other honest angles in this review. Skipping it is fine.",
    };
  }

  const uses = options.uses ?? [];
  const now = options.now ?? Date.now();
  const recentComments = recentUses(uses, now)
    .map((use) => use.comment)
    .filter((comment): comment is string => Boolean(comment));

  let blockedByRepetition = false;
  for (const [index, candidate] of remaining.entries()) {
    const idea = assessRepetition(candidate, undefined, uses, now);
    if (idea.kind === "SAME_IDEA") {
      blockedByRepetition = true;
      continue;
    }
    const shift = Number.parseInt(hashString(`${reference}|opener`), 36);
    const openers = fact ? fact.openers.map((_, i) => fact.openers[(shift + i) % fact.openers.length]) : [undefined];
    const variants = openers.flatMap((opener) => writeVariants(candidate, input, { tone, opener }));
    for (const variant of variants) {
      const gate = checkQuality(variant, { candidate, input, analysis, recentComments });
      if (!gate.passed) {
        if (gate.failures.includes("repeated_wording")) blockedByRepetition = true;
        continue;
      }
      return {
        ...base,
        recommendation: candidate.type,
        reason: candidate.reason,
        // The toast is added after the quality gate: it is a greeting, not content.
        comment: `${variant}${closer}`,
        factId: fact?.id,
        candidate,
        repetition: idea.kind,
        anglesLeft: remaining.length - index - 1,
      };
    }
  }

  return {
    ...base,
    recommendation: "SKIP",
    reason: blockedByRepetition
      ? "What I could say here would be the same kind of comment you used recently. Skipping keeps your comments from becoming interchangeable."
      : "I couldn't write something specific and honest enough from this review. Skip it, or write your own.",
  };
}
