import { isDark, useThemePreference } from "@/composables/useThemePreference";
import css from "@/styles/style.css?inline";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { nextTick } from "vue";

const mocks = vi.hoisted(() => ({
  isGuestSession: { value: false },
  store: {
    currentUser: {
      preferences: {} as Record<string, unknown>,
    },
  },
}));

vi.mock("@/plugins/auth", () => ({
  authManager: {
    isGuestAccessSession: () => mocks.isGuestSession.value,
  },
}));

vi.mock("@/plugins/store", () => ({
  store: mocks.store,
}));

enableAutoUnmount(afterEach);

describe("useThemePreference", () => {
  // the status bar takes its colours from the app's stylesheet
  beforeAll(() => {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
  });

  beforeEach(() => {
    vi.stubGlobal("localStorage", createStorage());
    mocks.isGuestSession.value = false;
    mocks.store.currentUser.preferences = {};
    stubMatchMedia(createMediaQueryMock(false));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.head
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => {
        meta.remove();
      });
  });

  it("applies the regular user's preference", async () => {
    mocks.store.currentUser.preferences.theme = "dark";
    const { applyThemePreference, themePreference } = mountComposable();
    expectTheme("dark");

    mocks.store.currentUser.preferences.theme = "light";
    applyThemePreference();
    await nextTick();

    expect(themePreference.value).toBe("light");
    expectTheme("light");
    // it belongs to the account, so the browser keeps no copy
    expect(localStorage).toHaveLength(0);
  });

  function createStorage(): Storage {
    const values = new Map<string, string>();
    return {
      get length() {
        return values.size;
      },
      clear() {
        values.clear();
      },
      getItem(key) {
        return values.get(key) ?? null;
      },
      key(index) {
        return Array.from(values.keys())[index] ?? null;
      },
      removeItem(key) {
        values.delete(key);
      },
      setItem(key, value) {
        values.set(key, value);
      },
    };
  }

  it("keeps guest appearance separate from the regular preference", async () => {
    mocks.isGuestSession.value = true;
    mocks.store.currentUser.preferences.theme = "dark";
    localStorage.setItem("frontend.settings.guest_theme", "light");
    const { applyThemePreference, themePreference } = mountComposable();

    applyThemePreference();
    await nextTick();

    expect(themePreference.value).toBe("light");
    expectTheme("light");
  });

  it("persists and applies a guest appearance selection", async () => {
    mocks.isGuestSession.value = true;
    const { setGuestThemePreference, themePreference } = mountComposable();
    expectTheme("light");

    setGuestThemePreference("dark");
    await nextTick();

    expect(localStorage.getItem("frontend.settings.guest_theme")).toBe("dark");
    expect(themePreference.value).toBe("dark");
    expectTheme("dark");
  });

  it("follows the system appearance in auto mode", () => {
    stubMatchMedia(createMediaQueryMock(true));

    const { themePreference } = mountComposable();

    expect(themePreference.value).toBe("auto");
    expectTheme("dark");
  });

  it("matches the status bar to the resolved theme background", () => {
    mocks.store.currentUser.preferences.theme = "light";
    const meta = createThemeColorMeta();

    mountComposable();

    expect(meta.content).toBe("#f5f5f5");
  });

  it("moves the status bar with the system scheme in auto mode", async () => {
    const media = createMediaQueryMock(false);
    stubMatchMedia(media);
    const meta = createThemeColorMeta();
    mountComposable();
    expect(meta.content).toBe("#f5f5f5");

    media.matches = true;
    media.dispatch();
    await nextTick();

    expect(meta.content).toBe("#181818");
  });

  function createThemeColorMeta(): HTMLMetaElement {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
    return meta;
  }

  it("exposes the resolved theme as isDark, also when the system scheme changes", async () => {
    const media = createMediaQueryMock(false);
    stubMatchMedia(media);
    mountComposable();
    expect(isDark.value).toBe(false);

    media.matches = true;
    media.dispatch();
    await nextTick();

    expect(isDark.value).toBe(true);
  });

  it("stops following the system scheme once a fixed theme is chosen", async () => {
    const media = createMediaQueryMock(false);
    stubMatchMedia(media);
    const { applyThemePreference } = mountComposable();

    mocks.store.currentUser.preferences.theme = "light";
    applyThemePreference();
    media.matches = true;
    media.dispatch();
    await nextTick();

    expectTheme("light");
  });

  it("keeps the app and the guest page on the same preference", async () => {
    const media = createMediaQueryMock(false);
    stubMatchMedia(media);
    const app = mountComposable();
    const guestPage = mountComposable();

    mocks.store.currentUser.preferences.theme = "light";
    app.applyThemePreference();
    media.matches = true;
    media.dispatch();
    await nextTick();

    expect(guestPage.themePreference.value).toBe("light");
    expectTheme("light");
  });

  function mountComposable() {
    let composable!: ReturnType<typeof useThemePreference>;
    mount({
      setup() {
        composable = useThemePreference();
        return () => null;
      },
    });
    return composable;
  }

  // the page shows a theme by its class, scripts read it from isDark
  function expectTheme(theme: "light" | "dark") {
    expect(document.documentElement.className).toBe(theme);
    expect(isDark.value).toBe(theme === "dark");
  }

  function stubMatchMedia(media: ReturnType<typeof createMediaQueryMock>) {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue(media),
    });
  }

  function createMediaQueryMock(matches: boolean) {
    const listeners: Array<(event: { matches: boolean }) => void> = [];
    return {
      matches,
      addEventListener: vi.fn((_event: string, cb: () => void) => {
        listeners.push(cb);
      }),
      removeEventListener: vi.fn((_event: string, cb: () => void) => {
        const idx = listeners.indexOf(cb);
        if (idx >= 0) listeners.splice(idx, 1);
      }),
      dispatch() {
        for (const cb of listeners) cb(this);
      },
    };
  }
});
