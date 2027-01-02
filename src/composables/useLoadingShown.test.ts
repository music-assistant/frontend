import { useLoadingShown } from "@/composables/useLoadingShown";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";

describe("useLoadingShown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a load that lasts, until it is done", async () => {
    const isLoading = ref(true);
    const shown = useLoadingShown(isLoading);
    expect(shown.value).toBe(false);

    vi.runAllTimers();
    expect(shown.value).toBe(true);

    isLoading.value = false;
    await nextTick();
    expect(shown.value).toBe(false);
  });

  it("never shows a quick load", async () => {
    const isLoading = ref(true);
    const shown = useLoadingShown(isLoading);

    isLoading.value = false;
    await nextTick();
    vi.runAllTimers();

    expect(shown.value).toBe(false);
  });
});
