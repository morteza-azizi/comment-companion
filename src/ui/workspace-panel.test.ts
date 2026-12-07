// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { HistoryStore, MemoryStore } from "../services/history-store";
import { WorkspaceController } from "../services/workspace-controller";
import { mountWorkspace, WORKSPACE_HOST_ID } from "./workspace-panel";

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const root = (): ShadowRoot => document.getElementById(WORKSPACE_HOST_ID)?.shadowRoot as ShadowRoot;
const comment = (): string => (root().querySelector(".comment-box") as HTMLTextAreaElement).value;
const button = (text: string): HTMLButtonElement =>
  Array.from(root().querySelectorAll("button")).find((b) => b.textContent === text) as HTMLButtonElement;

describe("workspace panel: tone and page facts", () => {
  it("switches tone and opening fact without losing the angle", async () => {
    document.body.innerHTML = "";
    const controller = new WorkspaceController({ store: new HistoryStore(new MemoryStore()), copy: async () => true });
    mountWorkspace({
      controller,
      initial: {
        wine: { wineName: "Saint-Émilion Grand Cru", producer: "Château Peymouton", ratingCount: 15, price: { amount: 18.84, currency: "EUR" } },
        review: { text: "Brombeeren und Tabak, würzig mit kräftigen Tanninen, anhaltend bis ins Finale", rating: 4 },
      },
    });
    for (let i = 0; i < 5; i += 1) await tick();

    const angle = controller.suggestion?.candidate?.id;
    expect(comment()).toMatch(/\?/);
    expect(comment()).toMatch(/Prost!$/);

    button("Remark").click();
    for (let i = 0; i < 5; i += 1) await tick();
    expect(comment()).not.toMatch(/\?/);
    expect(controller.suggestion?.candidate?.id).toBe(angle);

    button("15 ratings").click();
    for (let i = 0; i < 5; i += 1) await tick();
    expect(comment()).toMatch(/15 ratings/);

    button("€18.84").click();
    for (let i = 0; i < 5; i += 1) await tick();
    expect(comment()).toMatch(/€18\.84/);

    button("none").click();
    for (let i = 0; i < 5; i += 1) await tick();
    expect(comment()).not.toMatch(/€|ratings/);

    button("Question").click();
    for (let i = 0; i < 5; i += 1) await tick();
    expect(comment()).toMatch(/\?$/);
    expect(comment()).not.toMatch(/Prost!/);
  });
});
