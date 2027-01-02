import type { CommandOptions } from "./commandOptions";
import type {
  HiddenTrack,
  ItemMapping,
  MediaItemImage,
  StatisticsDistributionItem,
  StatisticsGranularity,
  StatisticsGroupBy,
  StatisticsHeatmapPoint,
  StatisticsListeningTimeItem,
  StatisticsPeriod,
  StatisticsSeasonalWrap,
  StatisticsTimeSeriesPoint,
  StatisticsTopItemResult,
  StatisticsUsers,
  MediaType,
} from "./interfaces";

type SendCommand = <Result>(
  command: string,
  args?: Record<string, unknown>,
  options?: CommandOptions,
) => Promise<Result>;

export class StatisticsApi {
  constructor(private readonly sendCommand: SendCommand) {}

  public async getTopItems(
    media_type: MediaType,
    period: StatisticsPeriod = "week",
    limit = 50,
    users: StatisticsUsers = {},
    latest_first = false,
  ): Promise<StatisticsTopItemResult[]> {
    return this.sendStatisticsCommand("statistics/top_items", {
      media_type,
      period,
      limit,
      latest_first,
      ...users,
    });
  }

  public async getPlaysOverTime(
    period: StatisticsPeriod = "week",
    granularity: StatisticsGranularity = "day",
    users: StatisticsUsers = {},
  ): Promise<StatisticsTimeSeriesPoint[]> {
    return this.sendStatisticsCommand("statistics/plays_over_time", {
      period,
      granularity,
      ...users,
    });
  }

  public async getListeningTimeOverTime(
    period: StatisticsPeriod = "week",
    granularity: StatisticsGranularity = "day",
    users: StatisticsUsers = {},
  ): Promise<StatisticsTimeSeriesPoint[]> {
    return this.sendStatisticsCommand("statistics/listening_time_over_time", {
      period,
      granularity,
      ...users,
    });
  }

  public async getListeningActivity(
    period: StatisticsPeriod = "week",
    users: StatisticsUsers = {},
  ): Promise<StatisticsHeatmapPoint[]> {
    return this.sendStatisticsCommand("statistics/listening_time_activity", {
      period,
      ...users,
    });
  }

  public async getListeningTime(
    period: StatisticsPeriod = "week",
    group_by: StatisticsGroupBy = "artist",
    limit = 10,
    users: StatisticsUsers = {},
  ): Promise<StatisticsListeningTimeItem[]> {
    return this.sendStatisticsCommand("statistics/listening_time", {
      period,
      group_by,
      limit,
      ...users,
    });
  }

  public async getGenreDistribution(
    period: StatisticsPeriod = "week",
    limit = 10,
    users: StatisticsUsers = {},
  ): Promise<StatisticsDistributionItem[]> {
    return this.sendStatisticsCommand("statistics/genre_distribution", {
      period,
      limit,
      ...users,
    });
  }

  public async getDecadeDistribution(
    period: StatisticsPeriod = "all_time",
    limit = 10,
    users: StatisticsUsers = {},
  ): Promise<StatisticsDistributionItem[]> {
    return this.sendStatisticsCommand("statistics/decade_distribution", {
      period,
      limit,
      ...users,
    });
  }

  /** The current user's wrap of the last three whole months, null when there is none. */
  public async getSeasonalWrap(): Promise<StatisticsSeasonalWrap | null> {
    return this.sendStatisticsCommand("statistics/seasonal_wrap", {});
  }

  public async hideTrack(
    item_id: string,
    provider: string,
    name: string,
    image?: MediaItemImage | null,
    options?: CommandOptions,
  ): Promise<void> {
    return this.sendCommand(
      "statistics/hide_track",
      { item_id, provider, name, image: image ?? null },
      options,
    );
  }

  public async showTrack(
    item_id: string,
    provider: string,
    options?: CommandOptions,
  ): Promise<void> {
    return this.sendCommand(
      "statistics/show_track",
      { item_id, provider },
      options,
    );
  }

  public async listHiddenTracks(): Promise<HiddenTrack[]> {
    return this.sendCommand(
      "statistics/list_hidden_tracks",
      {},
      { suppressGlobalError: true },
    );
  }

  private sendStatisticsCommand<T>(
    command: string,
    args: Record<string, unknown>,
  ): Promise<T> {
    // statistics bucket by calendar day and hour, so every command gets the
    // browser's IANA timezone; callers show their own inline error states
    return this.sendCommand<T>(
      command,
      { ...args, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      { suppressGlobalError: true },
    );
  }
}
