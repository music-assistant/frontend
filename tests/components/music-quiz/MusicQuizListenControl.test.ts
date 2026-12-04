import MusicQuizListenControl from "@/components/music-quiz/MusicQuizListenControl.vue";
import { flushPromises, mount } from "@vue/test-utils";
import { ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { listenIn, listenReady, toastError } = vi.hoisted(() => ({
  listenIn: {
    enableListenIn: vi.fn(),
    disableListenIn: vi.fn(),
    checkCanListenIn: vi.fn(),
  },
  listenReady: { restartWait: vi.fn() },
  toastError: vi.fn(),
}));

// Shared with the mocked composables so each test can drive them.
const canListenIn = ref(true);
const isListeningIn = ref(false);
const busy = ref(false);
const waiting = ref(false);
const gaveUp = ref(false);

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

vi.mock("vue-sonner", () => ({ toast: { error: toastError } }));

vi.mock("@/plugins/web_player", () => ({
  webPlayer: { primeAudio: () => true },
}));

vi.mock("@/composables/useListenIn", () => ({
  useListenIn: () => ({ canListenIn, isListeningIn, busy, ...listenIn }),
}));

vi.mock("@/composables/music-quiz/useMusicQuizListenReady", () => ({
  useMusicQuizListenReady: () => ({ waiting, gaveUp, ...listenReady }),
}));

const LABELS = {
  title: "listen",
  titleActive: "listening",
  descriptionVenue: "",
  descriptionRemote: "",
  tap: "tap",
  stop: "stop",
  poweredBy: "",
  errorNoWebPlayer: "no web player",
  errorListenIn: "",
  errorStopListenIn: "",
};

type ListenControl = InstanceType<typeof MusicQuizListenControl>;

function mountControl(mode: "remote" | "venue" = "remote") {
  const topBar = document.createElement("div");
  topBar.id = "guest-header-actions";
  document.body.append(topBar);
  const wrapper = mount(MusicQuizListenControl, {
    props: { mode, labels: LABELS },
    slots: { default: '<button data-testid="volume" />' },
    attachTo: document.body,
  });
  return { wrapper, topBar, control: wrapper.vm as unknown as ListenControl };
}

function find(testId: string) {
  return document.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
}

describe("MusicQuizListenControl", () => {
  beforeEach(() => {
    canListenIn.value = true;
    isListeningIn.value = false;
    busy.value = false;
    waiting.value = false;
    gaveUp.value = false;
    listenIn.enableListenIn.mockReset().mockResolvedValue(true);
    listenIn.disableListenIn.mockReset().mockResolvedValue(true);
    listenIn.checkCanListenIn.mockReset().mockResolvedValue(undefined);
    listenReady.restartWait.mockReset();
    toastError.mockReset();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    sessionStorage.clear();
  });

  it("puts the page's audio controls beside the headphones toggle in the top bar", async () => {
    const { wrapper, topBar } = mountControl();
    await wrapper.vm.$nextTick();

    expect(
      [...topBar.querySelectorAll("[data-testid]")].map((element) =>
        element.getAttribute("data-testid"),
      ),
    ).toEqual(["volume", "listen-toggle"]);
    wrapper.unmount();
  });

  describe("when the wait for this phone runs out", () => {
    it("closes the question, says why, and asks again once the phone connects", async () => {
      canListenIn.value = false;
      waiting.value = true;
      const { wrapper, control } = mountControl();
      await control.askAfterJoin("player-1");
      await flushPromises();
      expect(find("listen-prompt-confirm")?.disabled).toBe(true);
      expect(find("listen-prompt-confirm")?.textContent).toContain(
        "providers.music_quiz.listen_connecting",
      );

      waiting.value = false;
      gaveUp.value = true;
      await flushPromises();

      expect(find("listen-prompt")).toBeNull();
      expect(toastError).toHaveBeenCalledWith("no web player");
      // Not counted as a no, and the top-bar toggle stays to try again.
      expect(sessionStorage.length).toBe(0);
      expect(find("listen-toggle")?.disabled).toBe(false);

      canListenIn.value = true;
      await flushPromises();
      expect(find("listen-prompt")).not.toBeNull();
      wrapper.unmount();
    });

    it("says why when an earlier yes can't be picked up", async () => {
      sessionStorage.setItem("music-quiz-listen-answer:player-1", "yes");
      canListenIn.value = false;
      const { wrapper, control } = mountControl();
      await control.askAfterJoin("player-1");

      gaveUp.value = true;
      await flushPromises();

      expect(toastError).toHaveBeenCalledWith("no web player");
      expect(listenIn.enableListenIn).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it("keeps quiet when nobody was waiting for the music", async () => {
      canListenIn.value = false;
      const { wrapper } = mountControl();

      gaveUp.value = true;
      await flushPromises();

      expect(toastError).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it("lets the toggle wait again and start once the phone connects", async () => {
      canListenIn.value = false;
      const { wrapper } = mountControl();
      await flushPromises();
      // The wait now restarts, so the toggle shows Connecting… again.
      listenReady.restartWait.mockImplementation(() => {
        waiting.value = true;
      });

      find("listen-toggle")?.click();
      await flushPromises();
      expect(listenReady.restartWait).toHaveBeenCalledOnce();
      expect(listenIn.checkCanListenIn).toHaveBeenCalledOnce();
      expect(listenIn.enableListenIn).not.toHaveBeenCalled();

      canListenIn.value = true;
      await flushPromises();
      expect(listenIn.enableListenIn).toHaveBeenCalledOnce();
      wrapper.unmount();
    });
  });
});
