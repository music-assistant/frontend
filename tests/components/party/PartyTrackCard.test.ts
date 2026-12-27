import PartyTrackCard from "@/components/party/PartyTrackCard.vue";
import { usePartyConfig } from "@/composables/usePartyConfig";
import api from "@/plugins/api";
import {
  type PartyConfig,
  PlaybackState,
  type Player,
} from "@/plugins/api/interfaces";
import { store as storeModule } from "@/plugins/store";
import { mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { player } from "../../fixtures/player";
import { playerQueue } from "../../fixtures/playerQueue";
import { queueItem } from "../../fixtures/queueItem";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

vi.mock("@/plugins/api", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  const api = reactive({ queues: {}, queueElapsedTime: {}, providers: {} });
  return { api, default: api };
});

vi.mock("@/plugins/store", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  return { store: reactive({ activePlayer: undefined }) };
});

vi.mock("@/composables/usePartyConfig", async () => {
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  const config = ref(null);
  return { usePartyConfig: () => ({ config }) };
});

// the real store computes this; on the mock it is plain writable state
const store = storeModule as unknown as { activePlayer?: Player };

// epoch seconds the fake clock starts at
const NOW = 1_700_000_000;
const DURATION = 240;
const BAR_WIDTH = 960;
const MS_PER_PIXEL = (DURATION / BAR_WIDTH) * 1000;

const { config } = usePartyConfig();
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW * 1000);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
    BAR_WIDTH,
  );
  config.value = { show_progress_bar: true } as PartyConfig;
  store.activePlayer = player({ active_source: "queue-1" });
  api.queues = {
    "queue-1": playerQueue({ state: PlaybackState.PLAYING }),
  };
  api.queueElapsedTime = {
    "queue-1": { elapsed_time: 24, elapsed_time_last_updated: NOW },
  };
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("PartyTrackCard progress bar", () => {
  it("advances when the party config arrives after the card", async () => {
    config.value = null;
    mountCard();
    expect(wrapper!.find(".progress-fill").exists()).toBe(false);

    config.value = { show_progress_bar: true } as PartyConfig;
    await nextTick();
    expect(progress()).toBeCloseTo(0.1);

    await vi.advanceTimersByTimeAsync(24_000);
    expect(progress()).toBeCloseTo(0.2, 2);
  });

  it("redraws once for every pixel it moves", async () => {
    mountCard();
    // the first tick runs before the bar is on the page to be measured
    await vi.advanceTimersByTimeAsync(1000);

    expect(await countRedraws(20 * MS_PER_PIXEL)).toBe(20);
  });

  it("stops ticking while paused and picks up again after", async () => {
    mountCard();
    await wrapper!.setProps({ isPlaying: false });
    expect(vi.getTimerCount()).toBe(0);

    await wrapper!.setProps({ isPlaying: true });
    await vi.advanceTimersByTimeAsync(24_000);
    expect(progress()).toBeCloseTo(0.2, 2);
  });

  it("does not tick when the progress bar is turned off", () => {
    config.value = { show_progress_bar: false } as PartyConfig;
    mountCard();
    expect(vi.getTimerCount()).toBe(0);
  });
});

function mountCard() {
  wrapper = mount(PartyTrackCard, {
    props: {
      queueItem: queueItem({ duration: DURATION }),
      position: "current",
      isPlaying: true,
    },
    global: {
      stubs: { MarqueeText: true, MediaItemThumb: true, NowPlayingBadge: true },
    },
  });
}

/** How far the bar is filled, from 0 to 1. */
function progress(): number {
  const fill = wrapper!.get<HTMLElement>(".progress-fill").element;
  return Number(fill.style.getPropertyValue("--progress-scale"));
}

/** The number of times the bar changes within the given time. */
async function countRedraws(ms: number): Promise<number> {
  let redraws = 0;
  let last = progress();
  for (let elapsed = 0; elapsed < ms; elapsed += 10) {
    await vi.advanceTimersByTimeAsync(10);
    if (progress() !== last) redraws += 1;
    last = progress();
  }
  return redraws;
}
