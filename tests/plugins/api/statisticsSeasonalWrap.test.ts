import type { CommandOptions } from "@/plugins/api/commandOptions";
import { StatisticsApi } from "@/plugins/api/statistics";
import { describe, expect, it, vi } from "vitest";
import { seasonalWrap } from "../../fixtures/seasonalWrap";

describe("statistics API: seasonal wrap", () => {
  it("asks for the wrap in the local timezone without a global error toast", async () => {
    const wrap = seasonalWrap();
    const sendCommand = vi.fn(
      async (
        _command: string,
        _args?: Record<string, unknown>,
        _options?: CommandOptions,
      ): Promise<unknown> => wrap,
    );
    const api = new StatisticsApi(
      sendCommand as <Result>(
        command: string,
        args?: Record<string, unknown>,
        options?: CommandOptions,
      ) => Promise<Result>,
    );

    await expect(api.getSeasonalWrap()).resolves.toBe(wrap);

    expect(sendCommand).toHaveBeenCalledExactlyOnceWith(
      "statistics/seasonal_wrap",
      { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      { suppressGlobalError: true },
    );
  });
});
