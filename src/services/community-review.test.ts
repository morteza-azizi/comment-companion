// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { VivinoInjector } from "../adapters/vivino/injector";
import { WORKSPACE_HOST_ID } from "../ui/workspace-panel";
import { WinePageExtractor } from "./wine-page-extractor";

// Trimmed from a live, logged-out Vivino wine page (Tignanello, Dec 2026).
const PAGE = (note: string): string => `
<script type="application/ld+json">{"@type":"Product","name":"Tignanello","brand":{"name":"Antinori"},"aggregateRating":{"ratingValue":4.3,"ratingCount":24344}}</script>
<div id="all_reviews">
  <div class="communityReview__large--3IGr0" data-testid="communityReview">
    <div class="card__card--25az9"><span class="communityReview__reviewContent--3XlEp">
      <span class="userRating_userRating__1X0Ps"><span class="userRating_ratingNumber__cMtKU">4.5</span></span>
      <p class="MuiTypography-root">${note}</p>
    </span></div>
    <div class="communityReview__reviewInfo--2VN5b">
      <a href="/users/jasonhu9"></a>
      <span class="userAlias__userAlias--2kv4T">Jason Hu (9906 ratings)</span>
      <div class="communityReview__userActions--3yauL"><a aria-label="Like review"></a></div>
    </div>
  </div>
</div>`;

describe("community reviews on a wine page", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("reads text, score, reviewer and the wine", () => {
    document.body.innerHTML = PAGE("This is my first try of super tuscan!! Very strong berries.");
    const card = document.querySelector('[data-testid="communityReview"]') as Element;
    const result = WinePageExtractor.extractFromCommunityReview(card);
    expect(result.ok).toBe(true);
    expect(result.input.review.text).toContain("first try of super tuscan");
    expect(result.input.review.rating).toBe(4.5);
    expect(result.input.review.reviewer).toBe("Jason Hu");
    expect(result.input.review.url).toContain("/users/jasonhu9");
    expect(result.input.wine.wineName).toBe("Tignanello");
    expect(result.input.wine.producer).toBe("Antinori");
  });

  it("reports a review with no text instead of guessing", () => {
    document.body.innerHTML = PAGE("");
    const card = document.querySelector('[data-testid="communityReview"]') as Element;
    const result = WinePageExtractor.extractFromCommunityReview(card);
    expect(result.ok).toBe(false);
    expect(result.missing).toContain("review text");
  });

  it("adds one button per review, next to Like, and opens the workspace", () => {
    document.body.innerHTML = PAGE("Ordered by the glass as a Tuscany wine flight.");
    VivinoInjector.inject();
    VivinoInjector.inject();
    const buttons = document.querySelectorAll('[data-testid="communityReview"] [class*="userActions"] button');
    expect(buttons.length).toBe(1);
    (buttons[0] as HTMLButtonElement).click();
    expect(document.getElementById(WORKSPACE_HOST_ID)).not.toBeNull();
  });
});

describe("reviewer name on feed cards", () => {
  it("ignores share links such as 'Email'", () => {
    document.body.innerHTML = `
      <div class="user-activity-item">
        <a href="/users/anna/share?via=email">Email</a>
        <a href="/users/anna">Anna K</a>
        <p class="activity-note">Grippy tannins, long finish.</p>
      </div>`;
    const card = document.querySelector(".user-activity-item") as Element;
    expect(WinePageExtractor.extractFromCard(card).input.review.reviewer).toBe("Anna K");
  });
});

describe("vintage on a wine page", () => {
  it("is not given to a review unless the URL picks a year", () => {
    document.body.innerHTML = `<h1>Tignanello</h1>` + PAGE("Smooth and long.");
    document.title = "Antinori Tignanello 2019 | Vivino";
    const card = document.querySelector('[data-testid="communityReview"]') as Element;
    expect(WinePageExtractor.extractFromCommunityReview(card).input.wine.vintage).toBeUndefined();
  });
});

describe("price and rating count next to their labels", () => {
  it("reads them from a feed card", () => {
    document.body.innerHTML = `<div class="user-activity-item"><a href="/users/kees">Kees</a>
      <div><div><div>AVG. RATING</div><div>0,0</div><div>15 Ratings</div></div>
      <div><div>AVG. PRICE</div><div>18,84</div><div>EUR</div></div></div>
      <p class="activity-note">Brombeeren und Tabak, kräftige Tannine.</p></div>`;
    const wine = WinePageExtractor.extractFromCard(document.querySelector(".user-activity-item") as Element).input.wine;
    expect(wine.price).toEqual({ amount: 18.84, currency: "EUR" });
    expect(wine.ratingCount).toBe(15);
    expect(wine.rating).toBeUndefined();
  });
});
