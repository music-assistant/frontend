import { describe, expect, it, vi } from "vitest";
import { type TaskSchedule, TaskScheduleType } from "@/plugins/api/interfaces";
import { formatBackgroundTaskScheduleLabel } from "./backgroundTaskSchedule";

const EVERY_THREE = 3;

const scheduleLabelCalls = (schedule: TaskSchedule) => {
  const t = vi.fn((key: string) => key);
  formatBackgroundTaskScheduleLabel(schedule, t);
  return t.mock.calls as unknown[][];
};

describe("formatBackgroundTaskScheduleLabel", () => {
  it("passes the hour interval as the plural count", () => {
    const calls = scheduleLabelCalls({
      type: TaskScheduleType.HOURLY,
      enabled: true,
      every: EVERY_THREE,
    });

    expect(calls).toContainEqual([
      "background_tasks.schedule.every_hours",
      [EVERY_THREE],
      EVERY_THREE,
    ]);
  });

  it("passes the day interval as the plural count", () => {
    const calls = scheduleLabelCalls({
      type: TaskScheduleType.DAILY,
      enabled: true,
      every: EVERY_THREE,
      hour: 4,
      minute: 0,
    });

    const everyDaysCall = calls.find(
      ([key]) => key === "background_tasks.schedule.every_days_at",
    );
    expect(everyDaysCall?.[1]).toEqual([EVERY_THREE, expect.any(String)]);
    expect(everyDaysCall?.[2]).toBe(EVERY_THREE);
  });
});
