import { Scope, type User } from "@/plugins/api/interfaces";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { seasonalWrap } from "../fixtures/seasonalWrap";
import { user } from "../fixtures/user";

const { api, auth, store, setUserPreference } = vi.hoisted(() => ({
  api: { state: { value: "initialized" }, getSeasonalWrap: vi.fn() },
  auth: { hasScope: vi.fn() },
  store: {
    currentUser: undefined as User | undefined,
    dialogActive: false,
    showFullscreenPlayer: false,
    frameless: false,
  },
  setUserPreference: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({
  default: api,
  ConnectionState: { INITIALIZED: "initialized" },
}));
vi.mock("@/plugins/auth", () => ({ authManager: auth }));
vi.mock("@/plugins/store", () => ({ store }));
vi.mock("@/composables/userPreferences", () => ({ setUserPreference }));

const SEEN_PREFERENCE = "statistics.wrapSeen";
// the period of the fixture's wrap
const PERIOD = "2026-12-01";

// the state is module level, so every test starts from a fresh module
async function freshComposable() {
  vi.resetModules();
  return await import("@/composables/useSeasonalWrap");
}

beforeEach(() => {
  api.getSeasonalWrap.mockReset();
  api.getSeasonalWrap.mockResolvedValue(seasonalWrap());
  auth.hasScope.mockImplementation((scope) => scope === Scope.LIBRARY_READ);
  setUserPreference.mockReset();
  store.currentUser = user();
  store.dialogActive = false;
  store.showFullscreenPlayer = false;
  store.frameless = false;
});

describe("offerSeasonalWrap", () => {
  it("opens an unseen wrap by itself after an offer", async () => {
    const { offerSeasonalWrap, useSeasonalWrap } = await freshComposable();
    const { open, load } = useSeasonalWrap();

    offerSeasonalWrap();
    await load();

    expect(open.value).toBe(true);
  });

  it("leaves the wrap closed once its period was seen", async () => {
    store.currentUser = user({ preferences: { [SEEN_PREFERENCE]: PERIOD } });
    const { offerSeasonalWrap, useSeasonalWrap } = await freshComposable();
    const { open, load } = useSeasonalWrap();

    offerSeasonalWrap();
    await load();

    expect(open.value).toBe(false);
  });

  it("leaves the wrap closed without an offer", async () => {
    const { useSeasonalWrap } = await freshComposable();
    const { open, load } = useSeasonalWrap();

    await load();

    expect(open.value).toBe(false);
  });

  it("is used up by one request", async () => {
    api.getSeasonalWrap
      .mockRejectedValueOnce(new Error("connection lost"))
      .mockResolvedValueOnce(seasonalWrap());
    const { offerSeasonalWrap, useSeasonalWrap } = await freshComposable();
    const { open, load } = useSeasonalWrap();

    offerSeasonalWrap();
    await load();
    await load();

    expect(open.value).toBe(false);
  });

  it.each([
    ["another dialog", "dialogActive"],
    ["the fullscreen player", "showFullscreenPlayer"],
    ["a kiosk view", "frameless"],
  ] as const)(
    "leaves the wrap closed and unmarked while %s is shown",
    async (_case, flag) => {
      store[flag] = true;
      const { offerSeasonalWrap, useSeasonalWrap } = await freshComposable();
      const { open, load } = useSeasonalWrap();

      offerSeasonalWrap();
      await load();
      await nextTick();

      expect(open.value).toBe(false);
      expect(setUserPreference).not.toHaveBeenCalled();
    },
  );
});

describe("offerSeasonalWrap with a dialog on the page", () => {
  afterEach(() => document.body.replaceChildren());

  it.each([
    ["an open dialog", "dialog", "open", false],
    ["an open confirmation", "alertdialog", "open", false],
    ["a closed dialog", "dialog", "closed", true],
  ])("with %s", async (_case, role, state, opens) => {
    const dialog = document.createElement("div");
    dialog.setAttribute("role", role);
    dialog.dataset.state = state;
    document.body.append(dialog);
    const { offerSeasonalWrap, useSeasonalWrap } = await freshComposable();
    const { open, load } = useSeasonalWrap();

    offerSeasonalWrap();
    await load();

    expect(open.value).toBe(opens);
  });
});

describe("closing the wrap", () => {
  it.each([
    ["it opened by itself", true],
    ["it was opened by hand", false],
  ])("marks its period as seen when %s", async (_case, offered) => {
    const { offerSeasonalWrap, useSeasonalWrap } = await freshComposable();
    const { open, load } = useSeasonalWrap();
    if (offered) offerSeasonalWrap();
    await load();
    if (!offered) open.value = true;
    await nextTick();

    open.value = false;
    await nextTick();

    expect(setUserPreference).toHaveBeenCalledExactlyOnceWith(
      SEEN_PREFERENCE,
      PERIOD,
    );
  });

  it("writes nothing when its period is already the seen one", async () => {
    store.currentUser = user({ preferences: { [SEEN_PREFERENCE]: PERIOD } });
    const { useSeasonalWrap } = await freshComposable();
    const { open, load } = useSeasonalWrap();
    await load();
    open.value = true;
    await nextTick();

    open.value = false;
    await nextTick();

    expect(setUserPreference).not.toHaveBeenCalled();
  });

  it("writes nothing when the dialog closes because the wrap was dropped", async () => {
    api.getSeasonalWrap
      .mockResolvedValueOnce(seasonalWrap())
      .mockResolvedValueOnce(null);
    const { useSeasonalWrap } = await freshComposable();
    const { open, load } = useSeasonalWrap();
    await load();
    open.value = true;
    await nextTick();

    await load();
    await nextTick();

    expect(open.value).toBe(false);
    expect(setUserPreference).not.toHaveBeenCalled();
  });
});
