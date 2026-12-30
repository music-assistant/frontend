import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loadFace = vi.fn();
const originalFonts = Object.getOwnPropertyDescriptor(document, "fonts");

beforeEach(() => {
  vi.resetModules();
  loadFace.mockReset();
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { load: loadFace },
  });
});

afterEach(() => {
  if (originalFonts) Object.defineProperty(document, "fonts", originalFonts);
  else Reflect.deleteProperty(document, "fonts");
});

describe("loadMdiFont", () => {
  it("asks for the font once", async () => {
    loadFace.mockResolvedValue([{}]);
    const { loadMdiFont, mdiFontState } =
      await import("@/composables/useMdiFont");

    await Promise.all([loadMdiFont(), loadMdiFont()]);
    await loadMdiFont();

    expect(loadFace).toHaveBeenCalledTimes(1);
    expect(mdiFontState.value).toBe("ready");
  });

  it.each([
    ["the stylesheet", () => loadFace.mockResolvedValue([])],
    ["the font file", () => loadFace.mockRejectedValue(new Error("offline"))],
  ])("reports it when %s cannot be loaded", async (_, fail) => {
    fail();
    const { loadMdiFont, mdiFontState } =
      await import("@/composables/useMdiFont");

    await loadMdiFont();

    expect(mdiFontState.value).toBe("failed");
  });
});
