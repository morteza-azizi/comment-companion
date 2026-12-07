import { describe, expect, it } from "vitest";
import { closerFor, pageFacts } from "./page-facts";

const wine = { region: "Saint-Émilion Grand Cru", vintage: 2023, ratingCount: 15, price: { amount: 18.84, currency: "EUR" } };

describe("page facts", () => {
  it("only offers facts the page gave", () => {
    expect(pageFacts({ wine: {}, review: {} }, { sentiment: "neutral" })).toEqual([]);
    const ids = pageFacts({ wine, review: {} }, { sentiment: "neutral" }, 2026).map((fact) => fact.id);
    expect(ids).toEqual(["price", "ratings", "vintage", "region"]);
  });

  it("praises value only when the reviewer was positive", () => {
    const low = pageFacts({ wine, review: { rating: 2.5 } }, { sentiment: "negative" }, 2026);
    expect(low.find((f) => f.id === "price")?.openers.join(" ")).not.toMatch(/for the money|not bad/i);
    const high = pageFacts({ wine, review: { rating: 4.2 } }, { sentiment: "positive" }, 2026);
    expect(high.find((f) => f.id === "price")?.openers.join(" ")).toMatch(/€18\.84/);
  });

  it("does not call a widely rated wine under-rated", () => {
    const facts = pageFacts({ wine: { ratingCount: 183082 }, review: {} }, { sentiment: "neutral" });
    expect(facts.find((f) => f.id === "ratings")).toBeUndefined();
  });

  it("speaks of a young vintage only when it is young", () => {
    expect(pageFacts({ wine: { vintage: 2023 }, review: {} }, { sentiment: "neutral" }, 2026)[0]?.openers[0]).toMatch(/already/);
    expect(pageFacts({ wine: { vintage: 2010 }, review: {} }, { sentiment: "neutral" }, 2026)[0]?.openers[0]).toMatch(/16 years/);
  });

  it("toasts in the reviewer's language", () => {
    expect(closerFor("Brombeeren und Tabak, würzig mit kräftigen Tanninen")).toBe("Prost!");
    expect(closerFor("Mooie wijn, zachte tannines en een lange afdronk")).toBe("Proost!");
    expect(closerFor("Dark fruit and leather, long finish")).toBe("Cheers!");
  });
});
