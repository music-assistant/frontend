import PlayerFullscreenHeaderControls from "@/layouts/default/PlayerOSD/PlayerFullscreenHeaderControls.vue";
import UnavailableControlButton from "@/layouts/default/PlayerOSD/UnavailableControlButton.vue";
import AutoplayIcon from "@/layouts/default/PlayerOSD/PlayerControlBtn/AutoplayIcon.vue";
import CrossfadeIcon from "@/layouts/default/PlayerOSD/PlayerControlBtn/CrossfadeIcon.vue";
import QualityDetailsBtn from "@/components/QualityDetailsBtn.vue";
import api from "@/plugins/api";
import {
  CrossfadeMode,
  PlaybackState,
  PlayerType,
  type Player,
  type PlayerQueue,
} from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import { player } from "../fixtures/player";
import { shallowMount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

// Only what the crossfade and autoplay controls read is mocked; the rest of
// the header is stubbed out by shallowMount.
const queue = ref<Partial<PlayerQueue> | undefined>(undefined);
const hasActiveAudioPath = ref(false);
const autoplayApplicable = ref(false);
const autoplayEnabled = ref(false);
const repeatLocked = ref(false);
const setAutoplay = vi.fn();

vi.mock("@/plugins/router", () => ({ default: { push: vi.fn() } }));
vi.mock("@/plugins/api", () => ({
  default: {
    getProviderName: (providerId: string) =>
      providerId === "spotify--1" ? "Spotify" : providerId,
    queueCommandCrossfade: vi.fn(),
    players: {},
  },
}));
vi.mock("@/plugins/store", () => ({ store: { mobileLayout: false } }));
vi.mock("@/composables/useAudioOverlay", () => ({
  useAudioOverlay: () => ({ openOverlayDialog: vi.fn() }),
}));
vi.mock("@/composables/useActiveAudioPath", () => ({
  useActiveAudioPath: () => ({ hasActiveAudioPath }),
}));
vi.mock("@/layouts/default/PlayerOSD/useQueueModes", () => ({
  useQueueModes: () => ({
    queue,
    sources: ref([]),
    dynamicModeActive: ref(false),
    autoplayEnabled,
    autoplayApplicable,
    repeatLocked,
    setAutoplay,
  }),
}));

// the tooltip parts are stubbed but keep rendering their slots, so the control
// and its explanation are reachable without opening a real tooltip
const slotStub = { template: "<div><slot /></div>" };

function mountControls() {
  return shallowMount(PlayerFullscreenHeaderControls, {
    global: {
      stubs: {
        TooltipProvider: slotStub,
        Tooltip: slotStub,
        TooltipTrigger: slotStub,
        TooltipContent: slotStub,
        Button: { template: "<button><slot /></button>" },
      },
    },
  });
}

function seedQueue(crossfadeMode: CrossfadeMode): void {
  queue.value = {
    queue_id: "queue-1",
    active: true,
    crossfade_enabled: true,
    smart_fades_active: true,
    current_item: {
      streamdetails: {
        provider: "spotify--1",
        audio_processing: {
          queue_processing: { crossfade_mode: crossfadeMode },
        },
      },
    },
  } as unknown as Partial<PlayerQueue>;
}

// The autoplay toggle and the crossfade toggle share the Button stub, so each
// is picked out by its accessible name.
function findToggle(wrapper: ReturnType<typeof mountControls>, label: string) {
  return wrapper
    .findAll("button")
    .find((button) => button.attributes("aria-label") === label);
}

function findAutoplayToggle(wrapper: ReturnType<typeof mountControls>) {
  return findToggle(wrapper, "Autoplay");
}

function findCrossfadeToggle(wrapper: ReturnType<typeof mountControls>) {
  return findToggle(wrapper, "Crossfade");
}

describe("PlayerFullscreenHeaderControls", () => {
  beforeEach(() => {
    queue.value = undefined;
    hasActiveAudioPath.value = false;
    autoplayApplicable.value = false;
    autoplayEnabled.value = false;
    repeatLocked.value = false;
    setAutoplay.mockClear();
    vi.mocked(api.queueCommandCrossfade).mockClear();
    api.players = {};
  });

  it("does not animate a fade the source applied", () => {
    seedQueue(CrossfadeMode.SOURCE);

    const icon = mountControls().findComponent(CrossfadeIcon);

    expect(icon.props("smart")).toBe(false);
  });

  it("does not animate a standard fade", () => {
    seedQueue(CrossfadeMode.STANDARD_CROSSFADE);
    queue.value!.smart_fades_active = false;

    expect(mountControls().findComponent(CrossfadeIcon).props("smart")).toBe(
      false,
    );
  });

  it("animates our own smart fade", () => {
    seedQueue(CrossfadeMode.SMART_CROSSFADE);

    expect(mountControls().findComponent(CrossfadeIcon).props("smart")).toBe(
      true,
    );
  });

  it("mirrors the source fade details in the tooltip", () => {
    seedQueue(CrossfadeMode.SOURCE);

    const text = mountControls().text();

    expect(text).toContain("Crossfade");
    expect(text).toContain("Applied by Spotify");
    expect(text).not.toContain("Disable crossfade");
  });

  it("shows the quality pill when there is an active audio path", () => {
    hasActiveAudioPath.value = true;

    expect(mountControls().findComponent(QualityDetailsBtn).exists()).toBe(
      true,
    );
  });

  it("hides the quality pill without an active audio path", () => {
    hasActiveAudioPath.value = false;

    expect(mountControls().findComponent(QualityDetailsBtn).exists()).toBe(
      false,
    );
  });

  it("replaces the autoplay toggle with the repeat-lock explanation while repeat is on", () => {
    seedQueue(CrossfadeMode.SOURCE);
    autoplayApplicable.value = true;
    repeatLocked.value = true;

    const wrapper = mountControls();
    const lock = wrapper.findComponent(UnavailableControlButton);

    expect(lock.exists()).toBe(true);
    expect(lock.props("description")).toBe(
      "Autoplay has been automatically turned off because repeat is on",
    );
    expect(findAutoplayToggle(wrapper)).toBeUndefined();
    expect(setAutoplay).not.toHaveBeenCalled();
  });

  it("keeps the direct autoplay toggle while repeat is off", async () => {
    seedQueue(CrossfadeMode.SOURCE);
    autoplayApplicable.value = true;

    const wrapper = mountControls();
    const toggle = findAutoplayToggle(wrapper);

    expect(wrapper.findComponent(UnavailableControlButton).exists()).toBe(
      false,
    );
    expect(toggle).toBeDefined();

    await toggle!.trigger("click");

    expect(setAutoplay).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("marks the autoplay pill active only while autoplay is enabled", async () => {
    seedQueue(CrossfadeMode.SOURCE);
    autoplayApplicable.value = true;

    const wrapper = mountControls();

    expect(findAutoplayToggle(wrapper)!.attributes("data-active")).toBe(
      undefined,
    );

    autoplayEnabled.value = true;
    await wrapper.vm.$nextTick();

    expect(findAutoplayToggle(wrapper)!.attributes("data-active")).toBe("true");
  });

  describe("icon animations", () => {
    // activePlayer is a getter on the real store, but a plain field on the mock
    const mockedStore = store as { activePlayer?: Player };

    afterEach(() => {
      mockedStore.activePlayer = undefined;
    });

    function mountAnimatedIcons(playbackState: PlaybackState) {
      seedQueue(CrossfadeMode.SMART_CROSSFADE);
      autoplayApplicable.value = true;
      autoplayEnabled.value = true;
      mockedStore.activePlayer = player({ playback_state: playbackState });
      return mountControls();
    }

    it("run while the player plays", () => {
      const wrapper = mountAnimatedIcons(PlaybackState.PLAYING);

      expect(wrapper.findComponent(AutoplayIcon).props("paused")).toBe(false);
      expect(wrapper.findComponent(CrossfadeIcon).props("paused")).toBe(false);
    });

    it("stop while the player is paused", () => {
      const wrapper = mountAnimatedIcons(PlaybackState.PAUSED);

      expect(wrapper.findComponent(AutoplayIcon).props("paused")).toBe(true);
      expect(wrapper.findComponent(CrossfadeIcon).props("paused")).toBe(true);
    });
  });

  describe("crossfade availability", () => {
    const CROSSFADE_UNAVAILABLE =
      'Crossfade needs the "Continuous stream" playback method on this player. Change it in the settings of the player.';

    it("keeps the direct crossfade toggle while crossfade is available", async () => {
      seedQueue(CrossfadeMode.STANDARD_CROSSFADE);
      queue.value!.crossfade_available = true;

      const wrapper = mountControls();
      const toggle = findCrossfadeToggle(wrapper);

      expect(wrapper.findComponent(UnavailableControlButton).exists()).toBe(
        false,
      );
      expect(toggle!.attributes("data-active")).toBe("true");

      await toggle!.trigger("click");

      expect(api.queueCommandCrossfade).toHaveBeenCalledExactlyOnceWith(
        "queue-1",
        false,
      );
    });

    it("keeps the direct crossfade toggle when the server does not send availability", () => {
      seedQueue(CrossfadeMode.STANDARD_CROSSFADE);
      delete queue.value!.crossfade_available;

      const wrapper = mountControls();

      expect(findCrossfadeToggle(wrapper)).toBeDefined();
      expect(wrapper.findComponent(UnavailableControlButton).exists()).toBe(
        false,
      );
    });

    it("shows crossfade as unavailable with the reason, and not switched on", () => {
      seedQueue(CrossfadeMode.SMART_CROSSFADE);
      queue.value!.crossfade_available = false;

      const wrapper = mountControls();
      const lock = wrapper.findComponent(UnavailableControlButton);

      expect(lock.exists()).toBe(true);
      expect(lock.props("description")).toBe(CROSSFADE_UNAVAILABLE);
      expect(lock.attributes("aria-checked")).toBe("false");
      expect(lock.attributes("aria-disabled")).toBe("true");
      expect(lock.attributes("data-active")).toBeUndefined();
      expect(findCrossfadeToggle(wrapper)).toBeUndefined();
      expect(api.queueCommandCrossfade).not.toHaveBeenCalled();
    });

    it("points at the player that leads a group", () => {
      seedQueue(CrossfadeMode.STANDARD_CROSSFADE);
      queue.value!.crossfade_available = false;
      api.players = {
        "queue-1": { player_id: "queue-1", type: PlayerType.GROUP },
      } as unknown as Record<string, Player>;

      const lock = mountControls().findComponent(UnavailableControlButton);

      expect(lock.props("description")).toBe(
        'Crossfade needs the "Continuous stream" playback method on the player that leads this group. Change it in the settings of that player.',
      );
    });
  });
});
