import { useMoveMusicHere } from "@/composables/useMoveOrJoinOffer";
import { api } from "@/plugins/api";
import { PlaybackState, type Player } from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { player } from "../fixtures/player";
import { playerQueue } from "../fixtures/playerQueue";

vi.mock("@/plugins/api", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  const api = reactive({
    players: {} as Record<string, Player>,
    queues: {},
    queueCommandTransfer: vi.fn(),
  });
  return { api, default: api };
});

vi.mock("@/plugins/store", async () => {
  const { computed, reactive, ref } =
    await vi.importActual<typeof import("vue")>("vue");
  const { api } = await import("@/plugins/api");
  const activePlayerId = ref<string>();
  return {
    store: reactive({
      activePlayerId,
      activePlayer: computed(() =>
        activePlayerId.value ? api.players[activePlayerId.value] : undefined,
      ),
      companionPlayerId: undefined,
    }),
  };
});

vi.mock("@/plugins/web_player", () => ({
  webPlayer: { player_id: null },
  isPlaybackMode: () => false,
}));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

vi.mock("vue-sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/composables/userPreferences", async () => {
  const { computed } = await vi.importActual<typeof import("vue")>("vue");
  return {
    useUserPreferences: () => ({
      getPreference: (_key: string, defaultValue?: unknown) =>
        computed(() => defaultValue),
      setPreference: vi.fn(),
    }),
  };
});

enableAutoUnmount(afterEach);

const HINT_COUNT_KEY = "frontend.settings.move_here_hint_count";

/** Living room is selected and plays a queue, Kitchen and Bedroom are idle. */
function setUp(queueItems = 12) {
  api.players = {
    living_room: player({
      player_id: "living_room",
      name: "Living room",
      playback_state: PlaybackState.PLAYING,
      active_source: "living_room",
    }),
    kitchen: player({ player_id: "kitchen", name: "Kitchen" }),
    bedroom: player({ player_id: "bedroom", name: "Bedroom" }),
  };
  api.queues = {
    living_room: playerQueue({ queue_id: "living_room", items: queueItems }),
  };
  store.activePlayerId = "living_room";
}

function create() {
  let moveMusicHere!: ReturnType<typeof useMoveMusicHere>;
  const wrapper = mount(
    defineComponent({
      setup() {
        moveMusicHere = useMoveMusicHere();
        return () => h("div");
      },
    }),
  );
  return { ...moveMusicHere, wrapper };
}

describe("useMoveMusicHere hint", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => values.set(key, value),
    });
    setUp();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows on the first row that offers to move the music there", () => {
    const { hintPlayerId, showHint } = create();

    showHint(Object.values(api.players));

    expect(hintPlayerId.value).toBe("kitchen");
    expect(localStorage.getItem(HINT_COUNT_KEY)).toBe("1");
  });

  it("goes away by itself after two and a half seconds", () => {
    const { hintPlayerId, showHint } = create();
    showHint(Object.values(api.players));

    vi.advanceTimersByTime(2499);
    expect(hintPlayerId.value).toBe("kitchen");

    vi.advanceTimersByTime(1);
    expect(hintPlayerId.value).toBeUndefined();
  });

  it("shows three times on a device and then no more", () => {
    const { hintPlayerId, showHint, hideHint } = create();

    for (let shownCount = 1; shownCount <= 3; shownCount++) {
      showHint(Object.values(api.players));
      expect(hintPlayerId.value).toBe("kitchen");
      expect(localStorage.getItem(HINT_COUNT_KEY)).toBe(String(shownCount));
      hideHint();
    }

    showHint(Object.values(api.players));
    expect(hintPlayerId.value).toBeUndefined();
    expect(localStorage.getItem(HINT_COUNT_KEY)).toBe("3");
  });

  it("does not count when no row offers to move the music", () => {
    setUp(0);
    const { hintPlayerId, showHint } = create();

    showHint(Object.values(api.players));

    expect(hintPlayerId.value).toBeUndefined();
    expect(localStorage.getItem(HINT_COUNT_KEY)).toBeNull();
  });

  it("stays away when site data is blocked", () => {
    const blocked = () => {
      throw new DOMException("Access denied", "SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    const { hintPlayerId, showHint } = create();

    showHint(Object.values(api.players));

    expect(hintPlayerId.value).toBeUndefined();
  });

  it("goes away when the list closes", () => {
    const { hintPlayerId, showHint, wrapper } = create();
    showHint(Object.values(api.players));

    wrapper.unmount();

    expect(hintPlayerId.value).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});
