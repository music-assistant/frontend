import {
  getPlaysOverTimeGranularity,
  groupLongHistoryByYear,
} from "@/helpers/statistics_time_series";
import api, { ConnectionState } from "@/plugins/api";
import { eventbus } from "@/plugins/eventbus";
import {
  EventType,
  MediaType,
  type EventMessage,
  type PlaylogUpdate,
  type StatisticsDistributionItem,
  type StatisticsHeatmapPoint,
  type StatisticsListeningTimeItem,
  type StatisticsPeriod,
  type StatisticsTimeSeriesPoint,
  type StatisticsTopItemResult,
  type StatisticsUsers,
  type User,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";
import { toast } from "vue-sonner";

/** Rows in the top items table. */
export const TOP_ITEMS_LIMIT = 50;
/** The number one artist card only needs the first artist. */
export const TOP_ARTISTS_LIMIT = 1;
/** Entries asked for from the distribution and listening time commands. */
export const DISTRIBUTION_LIMIT = 10;
/** Keeps the radio card about as high as the space next to the artist times. */
export const TOP_RADIO_STATIONS_LIMIT = 5;
/**
 * The server's cap on statistics results, so the genre shares and "other"
 * are taken from every genre rather than only the top ten.
 */
export const GENRE_DISTRIBUTION_LIMIT = 500;
/** The server's cap on statistics results, as the finished books are counted. */
export const FINISHED_AUDIOBOOKS_LIMIT = 500;
/** Waits for a burst of finished tracks to settle before refreshing. */
export const PLAYLOG_REFRESH_DEBOUNCE_MS = 5000;
/** Other apps can sync their progress every few seconds. */
export const PROGRESS_REFRESH_INTERVAL_MS = 120_000;
// their listening time counts before they are finished, which radio never is
const MEASURED_MEDIA_TYPES = [
  MediaType.AUDIOBOOK,
  MediaType.PODCAST_EPISODE,
  MediaType.RADIO,
];
const LOAD_FAILED_TOAST_ID = "statistics-load-failed";

/** Everything the statistics views show for one period. */
export interface StatisticsData {
  playsOverTime: StatisticsTimeSeriesPoint[];
  topTracks: StatisticsTopItemResult[];
  topAlbums: StatisticsTopItemResult[];
  topArtists: StatisticsTopItemResult[];
  // seconds per weekday and hour
  listeningActivity: StatisticsHeatmapPoint[];
  listeningTime: StatisticsListeningTimeItem[];
  genreDistribution: StatisticsDistributionItem[];
  decadeDistribution: StatisticsDistributionItem[];
  // seconds per bucket
  audiobookPodcastListeningOverTime: StatisticsTimeSeriesPoint[];
  finishedAudiobooks: StatisticsTopItemResult[];
  audiobookListeningTime: StatisticsListeningTimeItem[];
  podcastListeningTime: StatisticsListeningTimeItem[];
  authorListeningTime: StatisticsListeningTimeItem[];
  narratorListeningTime: StatisticsListeningTimeItem[];
  radioListeningTime: StatisticsListeningTimeItem[];
}

export type StatisticsSection = keyof StatisticsData;

type StatisticsRequests = {
  [Section in StatisticsSection]: (
    period: StatisticsPeriod,
    topItemsLimit: number,
    users: StatisticsUsers,
  ) => Promise<StatisticsData[Section]>;
};

const REQUESTS: StatisticsRequests = {
  playsOverTime: async (period, _limit, users) =>
    groupLongHistoryByYear(
      await api.getPlaysOverTime(
        period,
        getPlaysOverTimeGranularity(period),
        users,
      ),
      period,
    ),
  topTracks: (period, limit, users) =>
    api.getTopItems(MediaType.TRACK, period, limit, users),
  topAlbums: (period, limit, users) =>
    api.getTopItems(MediaType.ALBUM, period, limit, users),
  // The number-one artist card always needs just one, regardless of the listing limit.
  topArtists: (period, _limit, users) =>
    api.getTopItems(MediaType.ARTIST, period, TOP_ARTISTS_LIMIT, users),
  listeningActivity: (period, _limit, users) =>
    api.getListeningActivity(period, users),
  listeningTime: (period, _limit, users) =>
    api.getListeningTime(period, "artist", DISTRIBUTION_LIMIT, users),
  genreDistribution: (period, _limit, users) =>
    api.getGenreDistribution(period, GENRE_DISTRIBUTION_LIMIT, users),
  decadeDistribution: (period, _limit, users) =>
    api.getDecadeDistribution(period, DISTRIBUTION_LIMIT, users),
  audiobookPodcastListeningOverTime: async (period, _limit, users) =>
    groupLongHistoryByYear(
      await api.getListeningTimeOverTime(
        period,
        getPlaysOverTimeGranularity(period),
        users,
      ),
      period,
    ),
  finishedAudiobooks: (period, _limit, users) =>
    api.getTopItems(
      MediaType.AUDIOBOOK,
      period,
      FINISHED_AUDIOBOOKS_LIMIT,
      users,
      true,
    ),
  audiobookListeningTime: (period, _limit, users) =>
    api.getListeningTime(period, "audiobook", DISTRIBUTION_LIMIT, users),
  podcastListeningTime: (period, _limit, users) =>
    api.getListeningTime(period, "podcast", DISTRIBUTION_LIMIT, users),
  authorListeningTime: (period, _limit, users) =>
    api.getListeningTime(period, "author", DISTRIBUTION_LIMIT, users),
  narratorListeningTime: (period, _limit, users) =>
    api.getListeningTime(period, "narrator", DISTRIBUTION_LIMIT, users),
  radioListeningTime: (period, _limit, users) =>
    api.getListeningTime(period, "radio", TOP_RADIO_STATIONS_LIMIT, users),
};

const usersKey = (users: Readonly<Ref<StatisticsUsers>> | undefined) =>
  JSON.stringify(users?.value ?? {});

const emptyData = (): StatisticsData => ({
  playsOverTime: [],
  topTracks: [],
  topAlbums: [],
  topArtists: [],
  listeningActivity: [],
  listeningTime: [],
  genreDistribution: [],
  decadeDistribution: [],
  audiobookPodcastListeningOverTime: [],
  finishedAudiobooks: [],
  audiobookListeningTime: [],
  podcastListeningTime: [],
  authorListeningTime: [],
  narratorListeningTime: [],
  radioListeningTime: [],
});

interface LatestLoadOptions<Result> {
  active: Readonly<Ref<boolean>>;
  // what is loaded; a change is a user's choice, such as a new period
  key: () => string;
  // whose finished tracks refresh the data; empty is the current user
  users?: Readonly<Ref<StatisticsUsers>>;
  request: () => Promise<Result>;
  // stores a result and tells whether any part of it failed
  apply: (result: Result) => boolean;
}

/**
 * Loads statistics while `active` and connected, again when the key changes
 * and, debounced, when a shown user finishes a track or, less often, makes
 * progress in an audiobook, podcast or radio station. Only the latest request
 * is applied.
 * `loading` is only set for the first load and for a change of key; any other
 * reload keeps the current data on screen until the new data arrives. A
 * failure toasts only when the user changed the key; views show their own
 * inline error for every failure.
 */
function useLatestLoad<Result>(options: LatestLoadOptions<Result>) {
  const loading = ref(false);
  let generation = 0;
  let disposed = false;
  let hasLoaded = false;
  let refreshTimer: ReturnType<typeof setTimeout> | undefined;
  let nextProgressRefresh = 0;

  const canLoad = () =>
    !disposed &&
    options.active.value &&
    api.state.value === ConnectionState.INITIALIZED;

  async function load(userTriggered: boolean): Promise<void> {
    const current = ++generation;
    if (!canLoad()) {
      loading.value = false;
      return;
    }
    const isCurrent = () => current === generation && canLoad();
    if (userTriggered || !hasLoaded) loading.value = true;
    try {
      const result = await options.request();
      if (!isCurrent()) return;
      hasLoaded = true;
      if (options.apply(result) && userTriggered) {
        toast.error($t("statistics_load_failed"), { id: LOAD_FAILED_TOAST_ID });
      }
    } finally {
      if (current === generation) loading.value = false;
    }
  }

  watch(
    [options.key, options.active, () => api.state.value],
    // the first run has no previous key, so only a later change is the user's
    ([key], previous) => {
      const previousKey: string | undefined = previous?.[0];
      void load(previousKey !== undefined && key !== previousKey);
    },
    { immediate: true },
  );

  const unsubscribe = api.subscribe(
    EventType.PLAYLOG_UPDATED,
    (event: EventMessage) => {
      const update = event.data as PlaylogUpdate | undefined;
      if (!update) return;
      const { fully_played, media_type } = update;
      if (!fully_played && !MEASURED_MEDIA_TYPES.includes(media_type)) return;
      const { users, all_users } = options.users?.value ?? {};
      const watched = users?.length ? users : [store.currentUser?.user_id];
      if (update.userid && !all_users && !watched.includes(update.userid)) {
        return;
      }
      let delay = PLAYLOG_REFRESH_DEBOUNCE_MS;
      if (!fully_played) {
        // the pending refresh covers this progress too
        if (refreshTimer) return;
        delay = Math.max(delay, nextProgressRefresh - Date.now());
        nextProgressRefresh = Date.now() + delay + PROGRESS_REFRESH_INTERVAL_MS;
      }
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        refreshTimer = undefined;
        void load(false);
      }, delay);
    },
  );

  const onHiddenChanged = () => {
    clearTimeout(refreshTimer);
    refreshTimer = undefined;
    void load(false);
  };
  eventbus.on("statisticsHiddenTracksChanged", onHiddenChanged);

  onScopeDispose(() => {
    disposed = true;
    generation++;
    clearTimeout(refreshTimer);
    unsubscribe();
    eventbus.off("statisticsHiddenTracksChanged", onHiddenChanged);
  });

  return { loading, refresh: () => load(false) };
}

interface UseStatisticsOptions {
  active: Readonly<Ref<boolean>>;
  period: Readonly<Ref<StatisticsPeriod>>;
  // only these are requested; the rest stay empty
  sections: readonly StatisticsSection[];
  // Album/track ranking size; defaults to TOP_ITEMS_LIMIT. Artists always use TOP_ARTISTS_LIMIT.
  topItemsLimit?: number;
  // whose plays are combined; omitted is the current user
  users?: Readonly<Ref<StatisticsUsers>>;
}

/** The statistics of a period, each section requested in parallel. */
export function useStatistics(options: UseStatisticsOptions) {
  const data = shallowRef<StatisticsData>(emptyData());
  const failed = shallowRef<ReadonlySet<StatisticsSection>>(new Set());

  const { loading, refresh } = useLatestLoad({
    active: options.active,
    key: () => `${options.period.value}:${usersKey(options.users)}`,
    users: options.users,
    request: () =>
      Promise.allSettled(
        options.sections.map((section) =>
          REQUESTS[section](
            options.period.value,
            options.topItemsLimit ?? TOP_ITEMS_LIMIT,
            options.users?.value ?? {},
          ),
        ),
      ),
    apply: (results) => {
      const next = emptyData();
      const failures = new Set<StatisticsSection>();
      results.forEach((result, index) => {
        const section = options.sections[index];
        if (result.status === "fulfilled") {
          (next as Record<StatisticsSection, unknown>)[section] = result.value;
        } else failures.add(section);
      });
      data.value = next;
      failed.value = failures;
      return failures.size > 0;
    },
  });

  return { data, failed, loading, refresh };
}

/** The type of items ranked in the top items table. */
export type TopItemsMediaType =
  MediaType.TRACK | MediaType.ALBUM | MediaType.ARTIST | MediaType.PLAYLIST;

interface UseStatisticsTopItemsOptions {
  active: Readonly<Ref<boolean>>;
  period: Readonly<Ref<StatisticsPeriod>>;
  mediaType: Readonly<Ref<TopItemsMediaType>>;
  // whose plays are combined; omitted is the current user
  users?: Readonly<Ref<StatisticsUsers>>;
}

interface TopItemsResult {
  items: StatisticsTopItemResult[];
  error: boolean;
}

/** The most played items of one media type, for the top items table. */
export function useStatisticsTopItems(options: UseStatisticsTopItemsOptions) {
  const items = shallowRef<StatisticsTopItemResult[]>([]);
  const error = ref(false);

  const { loading, refresh } = useLatestLoad({
    active: options.active,
    key: () =>
      `${options.period.value}:${options.mediaType.value}:${usersKey(options.users)}`,
    users: options.users,
    request: (): Promise<TopItemsResult> =>
      api
        .getTopItems(
          options.mediaType.value,
          options.period.value,
          TOP_ITEMS_LIMIT,
          options.users?.value ?? {},
        )
        .then(
          (result) => ({ items: result, error: false }),
          () => ({ items: [], error: true }),
        ),
    apply: (result) => {
      items.value = result.items;
      error.value = result.error;
      return result.error;
    },
  });

  return { items, error, loading, refresh };
}

/**
 * Every user, the current one first and the others by name, loaded once
 * `enabled`. `loaded` is also set when loading failed.
 */
export function useStatisticsUsers(enabled: Readonly<Ref<boolean>>) {
  const users = shallowRef<User[]>([]);
  const loaded = ref(false);

  watch(
    enabled,
    async (isEnabled) => {
      if (!isEnabled || loaded.value) return;
      try {
        const me = store.currentUser?.user_id;
        users.value = [...(await api.getAllUsers())].sort(
          (a, b) =>
            Number(b.user_id === me) - Number(a.user_id === me) ||
            statisticsUserName(a).localeCompare(statisticsUserName(b)),
        );
      } catch {
        toast.error($t("auth.users_load_failed"));
      } finally {
        loaded.value = true;
      }
    },
    { immediate: true },
  );

  return { users, loaded };
}

/** The name a user is shown with in statistics. */
export const statisticsUserName = (user: User) =>
  user.display_name || user.username;
