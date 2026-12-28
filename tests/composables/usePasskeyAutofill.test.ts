import { usePasskeyAutofill } from "@/composables/login/usePasskeyAutofill";
import { type PickedPasskey, pickAutofilledPasskey } from "@/helpers/passkeys";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, type EffectScope, ref } from "vue";

vi.mock("@/helpers/passkeys", () => ({ pickAutofilledPasskey: vi.fn() }));

const LIFETIME_MS = 300_000;
const CHECK_MS = 1000;

const picked: PickedPasskey = {
  challengeId: "challenge-1",
  answer: {} as PickedPasskey["answer"],
};

describe("offering passkeys at the username field", () => {
  const isOffered = ref(true);
  const onPicked = vi.fn();
  let scope: EffectScope;

  // of every request so far, whether it is aborted
  const requests = () =>
    vi
      .mocked(pickAutofilledPasskey)
      .mock.calls.map(([signal]) => signal.aborted);

  function offer() {
    scope = effectScope();
    scope.run(() => usePasskeyAutofill({ isOffered, onPicked }));
  }

  beforeEach(() => {
    vi.useFakeTimers();
    isOffered.value = true;
    vi.mocked(pickAutofilledPasskey).mockReturnValue(new Promise(() => {}));
  });

  afterEach(() => {
    scope.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetAllMocks();
  });

  it("replaces a request once the server no longer takes its answer", () => {
    offer();

    vi.advanceTimersByTime(LIFETIME_MS - CHECK_MS);
    expect(requests()).toEqual([false]);

    vi.advanceTimersByTime(CHECK_MS);
    expect(requests()).toEqual([true, false]);

    vi.advanceTimersByTime(LIFETIME_MS);
    expect(requests()).toEqual([true, true, false]);
  });

  it("replaces a request that expired while the device slept", () => {
    offer();

    vi.setSystemTime(Date.now() + LIFETIME_MS);
    vi.advanceTimersByTime(CHECK_MS);

    expect(requests()).toEqual([true, false]);
  });

  it("waits as long after a request that failed or whose prompt was closed", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(pickAutofilledPasskey)
      .mockRejectedValueOnce(new Error("Too many passkey prompts are open"))
      .mockResolvedValueOnce(null);
    offer();

    await vi.advanceTimersByTimeAsync(LIFETIME_MS - CHECK_MS);
    expect(requests()).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(LIFETIME_MS);
    expect(requests()).toHaveLength(2);
    expect(onPicked).not.toHaveBeenCalled();
  });

  it("stops at once when they are no longer offered", () => {
    offer();

    isOffered.value = false;
    expect(requests()).toEqual([true]);

    vi.advanceTimersByTime(2 * LIFETIME_MS);
    expect(requests()).toEqual([true]);
  });

  it("stops when the page goes away", () => {
    offer();

    scope.stop();
    vi.advanceTimersByTime(2 * LIFETIME_MS);

    expect(requests()).toEqual([true]);
  });

  it("hands over the passkey the user picks", async () => {
    vi.mocked(pickAutofilledPasskey).mockResolvedValue(picked);
    offer();
    await flushPromises();

    expect(onPicked).toHaveBeenCalledExactlyOnceWith(picked);
  });
});
