import { computed } from "vue";
import { describe, expect, it } from "vitest";
import {
  hasPlayerClock,
  registerPlayerClock,
  resolvePlayerClock,
} from "@/helpers/playerClock";

describe("playerClock", () => {
  it("returns the position of a registered player", () => {
    const unregister = registerPlayerClock("player-1", () => 42.5);
    expect(resolvePlayerClock("player-1")).toBe(42.5);
    unregister();
  });

  it("returns undefined for an unknown player", () => {
    expect(resolvePlayerClock("missing")).toBeUndefined();
    expect(resolvePlayerClock(undefined)).toBeUndefined();
  });

  it("does not remove a newer registration for the same player", () => {
    const first = registerPlayerClock("player-1", () => 1);
    const second = registerPlayerClock("player-1", () => 2);
    first();
    expect(resolvePlayerClock("player-1")).toBe(2);
    second();
    expect(resolvePlayerClock("player-1")).toBeUndefined();
  });
});

describe("hasPlayerClock", () => {
  it("tracks registrations reactively", () => {
    const registered = computed(() => hasPlayerClock("player-1"));
    expect(registered.value).toBe(false);

    const unregister = registerPlayerClock("player-1", () => 1);
    expect(registered.value).toBe(true);
    expect(hasPlayerClock(undefined)).toBe(false);

    unregister();
    expect(registered.value).toBe(false);
  });
});
