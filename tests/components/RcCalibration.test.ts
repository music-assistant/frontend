import RcCalibration from "@/components/room-correction/RcCalibration.vue";
import { eventbus } from "@/plugins/eventbus";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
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
    addCalibration: vi.fn(async () => CALIBRATION),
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
enableAutoUnmount(afterEach);

function mountCard(accepted = true) {
  return mount(RcCalibration, {
    attachTo: document.body,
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

  it("shows every control from the start, so nothing moves once the files are loaded", async () => {
    let answer!: (list: (typeof CALIBRATION)[]) => void;
    client.listCalibrations.mockReturnValueOnce(
      new Promise((resolve) => (answer = resolve)),
    );
    const wrapper = mountCard();
    await flushPromises();
    const select = () => wrapper.get("select").element;
    const buttons = () => wrapper.findAll("button").map((b) => b.text());

    expect(select().disabled).toBe(true);
    expect(select().selectedOptions[0].text).toBe("mic.txt");
    expect(buttons()).toEqual(["Delete file", "Add file"]);

    answer([CALIBRATION, OTHER]);
    await flushPromises();
    expect(select().disabled).toBe(false);
    expect(buttons()).toEqual(["Delete file", "Add file"]);
  });

  it("lets the user take the calibration away also when the files did not load", async () => {
    client.listCalibrations.mockRejectedValueOnce(new Error("Disk is full"));
    const wrapper = mountCard();
    await flushPromises();

    expect(wrapper.get("select").element.disabled).toBe(false);
  });

  it("asks before it deletes a calibration file, then moves the focus to adding one", async () => {
    client.listCalibrations.mockResolvedValue([CALIBRATION]);
    const wrapper = mountCard();
    await flushPromises();

    const button = wrapper
      .findAll("button")
      .find((b) => b.text() === "Delete file");
    await button!.trigger("click");

    expect(client.removeCalibration).not.toHaveBeenCalled();
    expect(confirmations).toHaveBeenCalledOnce();

    await confirmations.mock.calls[0][0].onConfirm();
    await flushPromises();
    expect(client.removeCalibration).toHaveBeenCalledWith("cal-1");
    expect(document.activeElement?.textContent?.trim()).toBe("Add file");
  });

  it("shows the session's calibration again after the server refused a pick", async () => {
    client.listCalibrations.mockResolvedValue([CALIBRATION, OTHER]);
    const wrapper = mountCard(false);
    await flushPromises();

    wrapper.find("select").element.focus();
    await wrapper.find("select").setValue("cal-2");
    await flushPromises();

    expect(wrapper.find("select").element.value).toBe("cal-1");
    expect(document.activeElement).toBe(wrapper.find("select").element);
  });

  it("keeps the focus while a pick is sent and takes back a second one", async () => {
    client.setCalibration.mockClear();
    client.listCalibrations.mockResolvedValue([CALIBRATION, OTHER]);
    let answer!: () => void;
    client.setCalibration.mockReturnValueOnce(
      new Promise<void>((resolve) => (answer = resolve)),
    );
    const wrapper = mountCard();
    await flushPromises();
    const select = wrapper.find("select");
    select.element.focus();

    await select.setValue("cal-2");
    expect(select.element.disabled).toBe(false);
    await select.setValue("");
    await flushPromises();
    expect(select.element.value).toBe("cal-2");
    answer();
    await flushPromises();

    expect(client.setCalibration.mock.calls).toEqual([["session-1", "cal-2"]]);
    expect(document.activeElement).toBe(select.element);
  });

  it("puts the focus back on adding a file once one is added", async () => {
    const wrapper = mountCard();
    await flushPromises();
    const input = wrapper.find<HTMLInputElement>("input[type=file]");
    Object.defineProperty(input.element, "files", {
      value: [new File(["20 0.1\n"], "mic.txt")],
    });

    await input.trigger("change");
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent?.trim()).toBe("Add file"),
    );

    expect(client.addCalibration).toHaveBeenCalledWith("mic.txt", "20 0.1\n");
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
