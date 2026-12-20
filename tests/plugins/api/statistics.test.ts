import { describe, expect, it } from "vitest";
import type { CommandOptions } from "@/plugins/api/commandOptions";
import { StatisticsApi } from "@/plugins/api/statistics";

describe("statistics API", () => {
  it.each([
    { method: "getPlaysOverTime", command: "statistics/plays_over_time" },
    {
      method: "getListeningTimeOverTime",
      command: "statistics/listening_time_over_time",
    },
  ] as const)(
    "sends the users and local timezone and suppresses the global error toast ($command)",
    async ({ method, command }) => {
      const calls: Array<{
        command: string;
        args?: Record<string, unknown>;
        options?: CommandOptions;
      }> = [];
      const api = new StatisticsApi(
        async <Result>(
          command: string,
          args?: Record<string, unknown>,
          options?: CommandOptions,
        ): Promise<Result> => {
          calls.push({ command, args, options });
          return [] as Result;
        },
      );

      await api[method]("month", "week", { users: ["alice", "bob"] });

      expect(calls).toEqual([
        {
          command,
          args: {
            period: "month",
            granularity: "week",
            users: ["alice", "bob"],
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          },
          options: { suppressGlobalError: true },
        },
      ]);
    },
  );
});
