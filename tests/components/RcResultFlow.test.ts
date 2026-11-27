import RcResultFlow from "@/components/room-correction/RcResultFlow.vue";
import { eventbus } from "@/plugins/eventbus";
import { i18n } from "@/plugins/i18n";
import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import {
  roomCorrectionResult,
  roomCorrectionSession,
} from "../fixtures/roomCorrection";

const confirmations = vi.fn();
eventbus.on("deleteConfirmationDialog", confirmations);

function mountFlow() {
  const save = vi.fn(async () => {});
  const wrapper = mount(RcResultFlow, {
    props: {
      session: {
        ...roomCorrectionSession({ state: "result" }),
        result: roomCorrectionResult({ selected: "detailed" }),
      },
      playerName: "Living room",
      save,
      busy: false,
    },
    global: { plugins: [i18n] },
  });
  const button = (label: string) =>
    wrapper.findAll("button").find((item) => item.text() === label)!;
  return { wrapper, save, button };
}

describe("RcResultFlow", () => {
  it("saves the version the server selected under the typed name", async () => {
    const { wrapper, save } = mountFlow();

    await wrapper.find("input").setValue(" Sofa ");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(save).toHaveBeenCalledWith("detailed", "Sofa");
  });

  it("discards the result only once the user confirms", async () => {
    const { wrapper, button } = mountFlow();

    await button("Discard").trigger("click");
    expect(wrapper.emitted("discard")).toBeUndefined();

    confirmations.mock.calls.at(-1)![0].onConfirm();
    expect(wrapper.emitted("discard")).toHaveLength(1);
  });
});
