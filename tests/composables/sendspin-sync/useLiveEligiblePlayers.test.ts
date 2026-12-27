import { useLiveEligiblePlayers } from "@/composables/sendspin-sync/useLiveEligiblePlayers";
import { EventType } from "@/plugins/api/interfaces";
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, ref } from "vue";

const listeners = vi.hoisted(() => [] as (() => void)[]);

vi.mock("@/plugins/api", () => ({
  api: {
    subscribe_multi: (events: EventType[], callback: () => void) => {
      listeners.push(callback);
      return () => listeners.splice(listeners.indexOf(callback), 1);
    },
  },
}));

function mountWith(active: boolean) {
  const reload = vi.fn(async () => undefined);
  const wrapper = mount(
    defineComponent({
      setup() {
        useLiveEligiblePlayers(reload, ref(active));
        return () => null;
      },
    }),
  );
  return { reload, wrapper };
}

describe("useLiveEligiblePlayers", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    listeners.length = 0;
  });

  it("reloads once after a burst of player events", async () => {
    const { reload } = mountWith(true);

    listeners.forEach((listener) => listener());
    listeners.forEach((listener) => listener());
    await vi.advanceTimersByTimeAsync(600);

    expect(reload).toHaveBeenCalledOnce();
  });

  it("does nothing while the picker is not shown", async () => {
    const { reload } = mountWith(false);

    listeners.forEach((listener) => listener());
    await vi.advanceTimersByTimeAsync(600);

    expect(reload).not.toHaveBeenCalled();
  });

  it("stops listening when the page goes away", () => {
    const { wrapper } = mountWith(true);

    wrapper.unmount();

    expect(listeners).toHaveLength(0);
  });
});
