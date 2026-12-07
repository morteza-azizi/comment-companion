import type { ReviewAnalysis } from "./review-analysis";
import { formatPrice, type ConversationInput } from "./wine-context";

// Facts the page itself shows (vintage, region, grape, price, number of
// ratings), turned into one short, true opening line. Nothing here is general
// wine knowledge: no "Merlot is usually plush", no "2023 was a hot year".
// Openers that carry a judgement ("a great find") only appear when the
// reviewer was positive themselves.

export type FactId = "price" | "ratings" | "vintage" | "region" | "grape";

export interface PageFact {
  id: FactId;
  /** Short chip label for the panel ("€18.84"). */
  label: string;
  /** Opening sentences that use this fact, most natural first. */
  openers: string[];
}

export const FACT_ORDER: readonly FactId[] = ["price", "ratings", "vintage", "region", "grape"];

function isPositive(input: ConversationInput, analysis: Pick<ReviewAnalysis, "sentiment">): boolean {
  if (typeof input.review.rating === "number") return input.review.rating >= 3.8;
  return analysis.sentiment === "positive";
}

/** A short name for the wine to use inside a sentence ("Saint-Émilion Grand Cru"). */
function wineShortName(input: ConversationInput): string | undefined {
  const { region, wineName } = input.wine;
  if (region) return region;
  if (wineName && wineName.length <= 40) return wineName;
  return undefined;
}

export function pageFacts(
  input: ConversationInput,
  analysis: Pick<ReviewAnalysis, "sentiment">,
  nowYear = new Date().getFullYear(),
): PageFact[] {
  const facts: PageFact[] = [];
  const { wine } = input;
  const positive = isPositive(input, analysis);
  const name = wineShortName(input);

  if (wine.price) {
    const price = formatPrice(wine.price);
    const forWhat = name ? `a ${name}` : "a bottle";
    facts.push({
      id: "price",
      label: price,
      openers: positive
        ? [`At around ${price} that's a lot of wine for the money.`, `Not bad at all for ${forWhat} at around ${price}.`]
        : [`At around ${price} on average, it's good to read an honest take.`],
    });
  }

  if (typeof wine.ratingCount === "number" && wine.ratingCount > 0 && wine.ratingCount < 100) {
    facts.push({
      id: "ratings",
      label: `${wine.ratingCount} ratings`,
      openers: [
        `Only ${wine.ratingCount} ratings so far, so a detailed note like this really helps.`,
        `With just ${wine.ratingCount} ratings on this one, notes like yours are gold.`,
      ],
    });
  }

  if (typeof wine.vintage === "number") {
    const age = nowYear - wine.vintage;
    const openers =
      age <= 3
        ? [`Brave to open a ${wine.vintage} already!`, `A ${wine.vintage} opened young, nice to read how it shows now.`]
        : age >= 10
          ? [`A ${wine.vintage}, ${age} years on, always a treat to read about.`, `Great to see a note on a ${wine.vintage}.`]
          : [`Good to read how the ${wine.vintage} is doing.`];
    facts.push({ id: "vintage", label: String(wine.vintage), openers });
  }

  if (wine.region) {
    facts.push({
      id: "region",
      label: wine.region,
      openers: positive
        ? [`Good to see some love for ${wine.region}.`, `Always nice to read a good note from ${wine.region}.`]
        : [`Good to read an honest note from ${wine.region}.`],
    });
  }

  const grape = wine.grapes?.[0];
  if (grape) {
    facts.push({
      id: "grape",
      label: grape,
      openers: [`Nice to read what the ${grape} does in this one.`],
    });
  }

  return facts;
}

// ---- toast in the reviewer's language -----------------------------------

const LANGUAGE_MARKERS: readonly { closer: string; words: RegExp }[] = [
  { closer: "Prost!", words: /\b(?:und|mit|ist|sehr|schön|lecker|nicht|dazu|bis|ins|der|die|das|ein|eine|abgang)\b/gi },
  { closer: "Proost!", words: /\b(?:en|het|een|lekker|mooi|mooie|niet|erg|heel|bij|afdronk|wijn)\b/gi },
  { closer: "Santé !", words: /\b(?:et|avec|très|bien|est|une|vin|bouche|nez|belle)\b/gi },
  { closer: "¡Salud!", words: /\b(?:y|con|muy|rico|vino|una|es|buena|bueno)\b/gi },
  { closer: "Salute!", words: /\b(?:e|con|molto|buono|vino|una|è|naso|bocca)\b/gi },
];

/** "Prost!" for a German note, "Cheers!" for English or anything unclear. */
export function closerFor(text: string): string {
  let best = { closer: "Cheers!", hits: 1 };
  for (const { closer, words } of LANGUAGE_MARKERS) {
    const hits = (text.match(words) ?? []).length;
    if (hits > best.hits) best = { closer, hits };
  }
  return best.closer;
}
