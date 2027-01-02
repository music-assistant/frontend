import { useStartingItems } from "@/composables/useStartingItems";
import { store } from "@/plugins/store";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/store", () => ({
  store: { activePlayer: { player_id: "kitchen" } },
}));

const selectPlayer = (playerId: string) => {
  store.activePlayer!.player_id = playerId;
};

describe("useStartingItems", () => {
  const { isStarting, markStarting } = useStartingItems();

  beforeEach(() => selectPlayer("kitchen"));

  it("follows each item until its request is done", () => {
    const done = markStarting(["library://track/1", "library://track/2"]);

    expect(isStarting("library://track/1")).toBe(true);
    expect(isStarting("library://track/2")).toBe(true);
    expect(isStarting("library://track/3")).toBe(false);

    done();
    expect(isStarting("library://track/1")).toBe(false);
    expect(isStarting("library://track/2")).toBe(false);
  });

  it("keeps an item that was asked for again until the last request is done", () => {
    const first = markStarting(["library://album/1"]);
    const second = markStarting(["library://album/1"]);

    first();
    expect(isStarting("library://album/1")).toBe(true);

    second();
    expect(isStarting("library://album/1")).toBe(false);
  });

  it("leaves the same item free on another player", () => {
    const done = markStarting(["library://track/1"]);

    selectPlayer("bedroom");
    expect(isStarting("library://track/1")).toBe(false);

    done();
    selectPlayer("kitchen");
    expect(isStarting("library://track/1")).toBe(false);
  });
});
