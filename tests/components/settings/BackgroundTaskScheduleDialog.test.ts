/**
 * @vitest-environment jsdom
 */
import BackgroundTaskScheduleDialog from "@/components/settings/background-tasks/BackgroundTaskScheduleDialog.vue";
import {
  type BackgroundTask,
  TaskScheduleType,
  TaskStatus,
} from "@/plugins/api/interfaces";
import { mount, type VueWrapper } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

// Identity conversions keep the weekdays independent of the test timezone.
vi.mock("@/helpers/backgroundTaskSchedule", () => ({
  convertBackgroundTaskScheduleToLocal: (schedule: unknown) => schedule,
  convertBackgroundTaskScheduleToUtc: (schedule: unknown) => schedule,
  formatLocalTaskScheduleWeekday: (day: number) => `day-${day}`,
  getBackgroundTaskBrowserTimeZone: () => "UTC",
}));

vi.mock("vue-i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-i18n")>();
  return { ...actual, useI18n: () => ({ t: (key: string) => key }) };
});

const passthrough = { template: "<div><slot /></div>" };

describe("BackgroundTaskScheduleDialog", () => {
  it("ticks the saved weekdays and toggles a weekday on click", async () => {
    const wrapper = mountDialog();

    expect(ticked(wrapper)).toEqual([1, 3]);

    await weekdayCheckbox(wrapper, 5).trigger("click");
    await weekdayCheckbox(wrapper, 1).trigger("click");

    expect(ticked(wrapper)).toEqual([3, 5]);

    await wrapper.findAll("button").at(-1)!.trigger("click");

    expect(wrapper.emitted("save")![0][0]).toMatchObject({
      days_of_week: [3, 5],
    });
  });

  it("keeps the weekdays unchanged while saving", async () => {
    const wrapper = mountDialog(true);

    await weekdayCheckbox(wrapper, 5).trigger("click");

    expect(ticked(wrapper)).toEqual([1, 3]);
  });
});

function mountDialog(saving = false): VueWrapper {
  return mount(BackgroundTaskScheduleDialog, {
    props: {
      open: true,
      saving,
      task: {
        id: "task-1",
        name: "Import playlists",
        status: TaskStatus.SUCCESS,
        schedule: {
          type: TaskScheduleType.WEEKLY,
          enabled: true,
          days_of_week: [1, 3],
          hour: 4,
          minute: 30,
        },
      } as BackgroundTask,
    },
    global: {
      stubs: {
        Dialog: passthrough,
        DialogContent: passthrough,
        DialogHeader: passthrough,
        DialogTitle: passthrough,
        DialogDescription: passthrough,
        DialogFooter: passthrough,
        Select: true,
        NumberField: true,
      },
    },
  });
}

function weekdayCheckbox(wrapper: VueWrapper, day: number) {
  return wrapper.findAll(".weekday-option")[day].get("[role=checkbox]");
}

function ticked(wrapper: VueWrapper): number[] {
  return [0, 1, 2, 3, 4, 5, 6].filter(
    (day) =>
      weekdayCheckbox(wrapper, day).attributes("aria-checked") === "true",
  );
}
