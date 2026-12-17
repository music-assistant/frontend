import RcCalibration from "@/components/room-correction/RcCalibration.vue";
import { eventbus } from "@/plugins/eventbus";
import { i18n } from "@/plugins/i18n";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

const CALIBRATION = { calibration_id: "cal-1", name: "mic.txt" };
const OTHER = { calibration_id: "cal-2", name: "other.txt" };

const { client } = vi.hoisted(() => ({
  client: {
    subscribeCalibrations: vi.fn(
      (_update: (list: { calibration_id: string; name: string }[]) => void) =>
        () => {},
    ),
    listCalibrations: vi.fn(async () => [] as (typeof CALIBRATION)[]),
    removeCalibration: vi.fn(),
    setCalibration: vi.fn(),
  },
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));

const confirmations = vi.fn();
eventbus.on("deleteConfirmationDialog", confirmations);
afterEach(() => confirmations.mockReset());

function mountCard(accepted = true) {
  return mount(RcCalibration, {
    props: {
      session: roomCorrectionSession({ calibration: CALIBRATION }),
      run: async (action: () => Promise<unknown>) => {
        await action();
        return accepted;
      },
    },
    global: { plugins: [i18n] },
  });
}

describe("RcCalibration", () => {
  it("shows the session's calibration also when the list does not have it", async () => {
    const wrapper = mountCard();
    await flushPromises();

    expect(wrapper.find("select").element.selectedOptions[0]?.text).toBe(
      "mic.txt",
    );
    expect(wrapper.text()).not.toContain("Delete file");
  });

  it("asks before it deletes a calibration file from the server", async () => {
    client.listCalibrations.mockResolvedValue([CALIBRATION]);
    const wrapper = mountCard();
    await flushPromises();

    const button = wrapper
      .findAll("button")
      .find((b) => b.text() === "Delete file");
    await button!.trigger("click");

    expect(client.removeCalibration).not.toHaveBeenCalled();
    expect(confirmations).toHaveBeenCalledOnce();
  });

  it("shows the session's calibration again after the server refused a pick", async () => {
    client.listCalibrations.mockResolvedValue([CALIBRATION, OTHER]);
    const wrapper = mountCard(false);
    await flushPromises();

    await wrapper.find("select").setValue("cal-2");
    await flushPromises();

    expect(wrapper.find("select").element.value).toBe("cal-1");
  });

  it("lists a file another device added and stops listening when closed", async () => {
    const stop = vi.fn();
    client.subscribeCalibrations.mockReturnValueOnce(stop);
    const wrapper = mountCard();
    await flushPromises();

    const update = client.subscribeCalibrations.mock.calls.at(-1)![0];
    update([OTHER, CALIBRATION]);
    await flushPromises();
    const names = wrapper.findAll("option").map((option) => option.text());
    expect(names).toContain("other.txt");

    wrapper.unmount();
    expect(stop).toHaveBeenCalledOnce();
  });
});
