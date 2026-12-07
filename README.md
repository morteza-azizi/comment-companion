# Vivino Conversation Companion

A small Chrome extension that helps you decide **whether** to join a conversation on a Vivino review, and, if so, **what** is worth saying. It is not a comment generator. It skips reviews with nothing to respond to (pure praise, a single word), and finds an honest opener in the rest.

It never posts anything. It never writes into Vivino's comment box. You read the suggestion, edit it if you like, copy it and paste it yourself.

## What it does

1. **Gets the context.** From a Vivino review card or from text you paste or type. Every field is optional: wine, producer, vintage, region, grapes, average rating, number of ratings, average price, review text, reviewer.
2. **Analyses the review.** It separates what the reviewer said (quoted), a cautious reading of it, and what the review does not tell you (food, serving, price...). It never adds general wine knowledge ("Merlot is usually plush").
3. **Decides.** One of: skip, ask a specific question, share an observation, compare perspectives, respectfully disagree, acknowledge a specific insight, explore the difference, or ask for more context. Generic reviews ("Great wine!") produce SKIP.
4. **Writes at most one comment.** It is short, anchored to a phrase from the review, and passes a quality gate: no generic praise, no echoing the review, no invented tasting experience, no characteristics the review did not mention.
   - **Tone:** *Remark* (a friendly reaction), *Remark + question* (default) or *Question*.
   - **Open with a page fact:** price, number of ratings, vintage, region or grape, as the page shows them. Click a chip to choose one, or *none*. Judgements such as "a lot of wine for the money" only appear when the reviewer was positive.
   - Remarks end with a toast in the reviewer's language (Prost!, Proost!, Cheers!...). The toast is added after the quality gate.
5. **Keeps you in control.** Copy, edit, "Another angle" or Skip.
6. **Remembers locally.** Interactions are stored in `chrome.storage.local`. Repeating yourself is discouraged: the same wording or the same underlying idea as a comment you recently used is rejected. A different angle on the same topic is allowed.
7. **Outcomes are yours to record.** If someone replied and the reply was meaningful, you can note it. The extension cannot see replies and never claims to.

### Honesty rules

- First-person claims ("I tasted...", "I prefer...") only appear if you typed them in **My own impression**, and then verbatim.
- "Share an observation" and "Respectfully disagree" are only offered when you supply that impression.
- Facts come from the page only: no general claims about grapes, regions or vintages.
- No network requests, no backend, no analytics, no LLM. The wording comes from sentence frames, and the quality gate checks every result.

## Install and run

Requirements: Node.js 20+ and Chrome or another Chromium browser.

```bash
npm install
npm run build
```

Then open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the `dist` folder. Open any page on `https://www.vivino.com`.

- On a wine page, click the 🍷 button next to "Like" on any community review.
- In your activity feed, click the 🍷 button next to a review's comment box.
- Or click the floating launcher at the bottom right to paste a review manually. On a wine page (`/w/<id>`), the wine details are pre-filled.

## Develop and test

```bash
npm test            # vitest, full suite (jsdom tests included)
npx tsc --noEmit    # typecheck
npm run build       # typecheck and production build into dist/
npm run dev         # vite dev build with the CRX plugin
```

There is no linter configured.

## Layout

```
src/
  domain/      pure logic: review analysis, opportunity decision, quality gate,
               repetition fingerprints, interaction history
  services/    comment writer, companion pipeline, manual input parsing,
               Vivino extraction, storage, workspace controller
  adapters/    Vivino page integration (injects the trigger and launcher)
  ui/          Shadow DOM workspace panel
```

Pipeline: `analyzeReview` -> `decideOpportunity` -> `writeVariants` -> `checkQuality` -> `assessRepetition` -> user approval.

## Known limits

- Community reviews on wine pages were checked against a live page (December 2026). Activity-feed cards need a login and are still unverified. If a card cannot be read, the panel opens with what it found and asks you to paste the rest.
- Vivino can change its markup at any time. Manual input always works.
- Runs of Vivino flavour tags at the end of a review ("leather oak tobacco") are treated as tags, not prose. The reviewer's own words come first.
- Stories are read too: where they drank it ("by the glass", "at a dinner party"), first tries, and vintage comparisons ("rivals 97, 01 and 04").
- The tasting vocabulary covers common English, German, Dutch, French, Spanish and Italian terms. Suggestions are written in English and quote the reviewer's own words. Reviews with unusual wording can still get SKIP or "more context".
- Wording is template-based, so it is plain by design.
- Not tested: loading the built extension in a logged-in Vivino session.

Please follow Vivino's terms of service and keep your own pace. This tool is meant to reduce noise, not produce it.

## License

MIT
