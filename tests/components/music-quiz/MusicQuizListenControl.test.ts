import MusicQuizListenControl from "@/components/music-quiz/MusicQuizListenControl.vue";
import { mount } from "@vue/test-utils";
import { ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

vi.mock("@/composables/useListenIn", () => ({
  useListenIn: () => ({
    canListenIn: ref(true),
    isListeningIn: ref(false),
    busy: ref(false),
    enableListenIn: vi.fn(),
    disableListenIn: vi.fn(),
    checkCanListenIn: vi.fn(),
  }),
}));

vi.mock("@/composables/music-quiz/useMusicQuizListenReady", () => ({
  useMusicQuizListenReady: () => ({
    waiting: ref(false),
    timedOut: ref(false),
    restartWait: vi.fn(),
  }),
}));

const LABELS = {
  title: "listen",
  titleActive: "listening",
  descriptionVenue: "",
  descriptionRemote: "",
  tap: "tap",
  stop: "stop",
  poweredBy: "",
  errorNoWebPlayer: "",
  errorListenIn: "",
  errorStopListenIn: "",
};

describe("MusicQuizListenControl", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("puts the page's audio controls beside the headphones toggle in the top bar", async () => {
    const topBar = document.createElement("div");
    topBar.id = "guest-header-actions";
    document.body.append(topBar);

    const wrapper = mount(MusicQuizListenControl, {
      props: { mode: "remote", labels: LABELS },
      slots: { default: '<button data-testid="volume" />' },
      attachTo: document.body,
    });
    await wrapper.vm.$nextTick();

    expect(
      [...topBar.querySelectorAll("[data-testid]")].map((element) =>
        element.getAttribute("data-testid"),
      ),
    ).toEqual(["volume", "listen-toggle"]);
    wrapper.unmount();
  });
});
