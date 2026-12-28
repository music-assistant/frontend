import type {
  FrequencyRange,
  RoomCorrectionAboutRoom,
  RoomCorrectionCentering,
  RoomCorrectionReflection,
  RoomCorrectionResult,
  RoomCorrectionRingingMode,
  RoomCorrectionSession,
  RoomCorrectionSummary,
  RoomCorrectionVariant,
} from "@/composables/room-correction/types";
import { AudioChannel } from "@/plugins/api/interfaces";
import { $t, i18n } from "@/plugins/i18n";
import { formatNumber } from "./audioProcessing";
import { formatFrequency, variantTitle } from "./room_correction";
import { speakerName } from "./room_correction_measuring";

// What the About your room section shows of a result.
export interface AboutRoomView {
  room: RoomCorrectionAboutRoom;
  // the modes the correction cuts
  ringing: RoomCorrectionRingingMode[];
  centering: RoomCorrectionCentering | null;
  timing: RoomCorrectionResult["timing"];
  summary: RoomCorrectionSummary;
  reflections: RoomCorrectionReflection[];
  // the speaker processes its own bass
  speakerBass: boolean;
  earlySound: RoomCorrectionResult["early_sound"];
  // the version the room is shown before and after
  variant: RoomCorrectionVariant;
  // measured at one seat, where the versions turn the louder speaker down
  seat: boolean;
}

// the chart colors alone are too faint for a line on the light background
export function channelColor(channel: string): string {
  const color =
    channel === AudioChannel.FR ? "var(--chart-2)" : "var(--chart-1)";
  return `color-mix(in oklab, ${color}, var(--foreground) 15%)`;
}

/** The dashes of a speaker's line in px, which tell the lines apart without color. */
export function channelDash(channel: string): number[] | null {
  return channel === AudioChannel.FR ? [6, 4] : null;
}

/** What About your room shows of a session's result, for the version it has selected. */
export function aboutRoomView(
  session: Pick<RoomCorrectionSession, "mode"> & {
    result: RoomCorrectionResult;
  },
): AboutRoomView {
  const { result } = session;
  return {
    room: result.about_room,
    // the server keeps the measured ringing also while its correction is off
    ringing: result.design.options.ringing_correction ? result.ringing : [],
    centering: result.centering,
    timing: result.timing,
    summary: result.summary,
    reflections: result.reflections,
    speakerBass: result.speaker_bass,
    earlySound: result.early_sound,
    variant: result.selected,
    seat: session.mode === "seat",
  };
}

export type FindingChart = "response" | "early";

// A numbered note on a graph, opened by hovering or tapping its number.
export interface RoomFinding {
  number: number;
  chart: FindingChart;
  // the frequency in Hz, or the delay in ms on the early sound graph
  at: number;
  channels: string[];
  label: string;
  title: string;
  text: string;
  // what the note says while the graph shows the corrected room
  titleAfter: string;
  textAfter: string;
  status: string;
  corrected: boolean;
}

// the distance sound travels in 1 ms
const CM_PER_MS = 34.3;
// a ringing note counts as corrected when it fades at least this much sooner
const RINGING_FIXED_S = 0.05;
// curves are drawn around their mean level in this band, where rooms change the sound least
const REFERENCE_BAND_HZ: FrequencyRange = [200, 2000];
// smaller differences between the speakers are not worth mentioning
const BALANCE_MIN_DB = 0.5;
const ARRIVAL_MIN_MS = 0.1;
// echo distances are shown in steps a tape measure can find
const REFLECTION_STEP_CM = 5;
// the audible range the frequency graph spans
const AUDIBLE_RANGE_HZ: FrequencyRange = [20, 20000];

/** The numbered notes of both graphs: corrected ringing notes first, then the echoes. */
export function roomFindings(view: AboutRoomView): RoomFinding[] {
  const ringing = view.ringing
    .filter((mode) => mode.before_s - mode.after_s >= RINGING_FIXED_S)
    .map((mode): Omit<RoomFinding, "number"> => {
      const freq = formatFrequency(mode.freq_hz);
      const before = localNumber(mode.before_s, 2);
      const after = localNumber(mode.after_s, 2);
      return {
        chart: "response",
        at: mode.freq_hz,
        channels: mode.channels,
        label: $t("room_correction.about.ringing.label", { freq }),
        title: $t("room_correction.about.ringing.title", { freq }),
        text: $t("room_correction.about.ringing.text", { before, after }),
        titleAfter: $t("room_correction.about.ringing.title_after", { freq }),
        textAfter: $t("room_correction.about.ringing.text_after", {
          before,
          after,
        }),
        status: $t("room_correction.about.corrected"),
        corrected: true,
      };
    });
  const echoes = view.reflections.map((echo): Omit<RoomFinding, "number"> => {
    const { title, text } = echoText(echo);
    return {
      chart: "early",
      at: echo.extra_cm / CM_PER_MS,
      channels: echo.channels,
      label: $t("room_correction.about.echo.label", { cm: echoCm(echo) }),
      title,
      text,
      titleAfter: title,
      textAfter: text,
      status: $t("room_correction.about.echo.chip"),
      corrected: false,
    };
  });
  return [...ringing, ...echoes].map((finding, index) => ({
    ...finding,
    number: index + 1,
  }));
}

function localNumber(value: number, digits: number): string {
  return formatNumber(value, digits, i18n.global.locale.value);
}

function echoCm(echo: RoomCorrectionReflection): number {
  return Math.round(echo.extra_cm / REFLECTION_STEP_CM) * REFLECTION_STEP_CM;
}

// an echo that follows one speaker of a pair comes from a surface near it, and a single speaker tells no direction
function echoWhere(
  echo: RoomCorrectionReflection,
): "left" | "right" | "both" | "single" {
  if (echo.channels.length !== 1) return "both";
  if (echo.channels[0] === AudioChannel.FL) return "left";
  return echo.channels[0] === AudioChannel.FR ? "right" : "single";
}

function echoText(echo: RoomCorrectionReflection): {
  title: string;
  text: string;
} {
  return {
    title: $t(`room_correction.about.echo.where_${echoWhere(echo)}`),
    text: [
      $t("room_correction.about.echo.text", {
        cm: echoCm(echo),
        ms: localNumber(echo.extra_cm / CM_PER_MS, 1),
      }),
      $t("room_correction.about.echo.spots", {
        spots: echo.spots,
        total: echo.spots_total,
      }),
    ].join(" "),
  };
}

// mean level of a curve within a frequency band, used to center curves on 0 dB
function bandMeanDb(
  freqHz: number[],
  levelDb: number[],
  band: FrequencyRange,
): number {
  const inBand = levelDb.filter(
    (_, index) => freqHz[index] >= band[0] && freqHz[index] <= band[1],
  );
  if (inBand.length === 0) return 0;
  return inBand.reduce((sum, value) => sum + value, 0) / inBand.length;
}

/** The gray areas of the frequency graph: below and above what a version corrects, and the gaps in between. */
export function unchangedRanges(
  summary: RoomCorrectionSummary,
): FrequencyRange[] {
  const range = summary.corrected_range_hz;
  if (!range) return [AUDIBLE_RANGE_HZ];
  const [low, high] = AUDIBLE_RANGE_HZ;
  return [
    ...(range[0] > low ? [[low, range[0]] as FrequencyRange] : []),
    ...summary.unchanged_ranges_hz,
    ...(range[1] < high ? [[range[1], high] as FrequencyRange] : []),
  ];
}

/** Each speaker's curves around the mean of its measured curve, so both meet where nothing is corrected. */
export function centeredCurves(
  room: RoomCorrectionAboutRoom,
): Record<string, { before: number[]; after: number[] }> {
  return Object.fromEntries(
    Object.entries(room.channels).map(([channel, curves]) => {
      const mean = bandMeanDb(
        room.freq_hz,
        curves.before_db,
        REFERENCE_BAND_HZ,
      );
      return [
        channel,
        {
          before: curves.before_db.map((value) => value - mean),
          after: curves.after_db.map((value) => value - mean),
        },
      ];
    }),
  );
}

// One entry of Also found.
export interface AlsoFound {
  key: string;
  title: string;
  text: string;
  channels: string[];
  status: string | null;
  corrected: boolean;
}

/** What else the measurement found, the echoes too when there is no graph to mark them on. */
export function alsoFound(view: AboutRoomView): AlsoFound[] {
  const items: AlsoFound[] = [];
  const balance = balanceFinding(view.centering, view.seat);
  if (balance) items.push(balance);
  const timing = timingFinding(view);
  if (timing) items.push(timing);
  if (view.speakerBass) {
    items.push({
      key: "speaker_bass",
      title: $t("room_correction.about.also.speaker_bass"),
      text: $t("room_correction.about.also.speaker_bass_text"),
      channels: [],
      status: null,
      corrected: false,
    });
  }
  if (!Object.keys(view.earlySound).length) {
    view.reflections.forEach((echo, index) => {
      items.push({
        key: `echo-${index}`,
        ...echoText(echo),
        channels: echo.channels,
        status: $t("room_correction.about.echo.chip"),
        corrected: false,
      });
    });
  }
  return items;
}

// how late the bass is, when the picked timing version makes it earlier, or Bass timing would
function timingFinding({ timing, variant }: AboutRoomView): AlsoFound | null {
  const corrected = variant === "bass_timing" || variant === "full_timing";
  const version = corrected ? variant : "bass_timing";
  const channels = [AudioChannel.FL, AudioChannel.FR, AudioChannel.ALL].filter(
    (channel) => timing?.[channel],
  );
  const before = channels.map((channel) =>
    Math.round(timing![channel]!.before_ms),
  );
  // the later speaker tells how late the bass still is
  const after = Math.round(
    Math.max(
      ...channels.map((channel) => timing![channel]!.after_ms[version] ?? NaN),
    ),
  );
  // no speaker gives no number, which compares as false too
  if (!(Math.max(...before) > after)) return null;
  const values = { version: variantTitle(version), after };
  return {
    key: "bass_timing",
    title: $t("room_correction.about.also.bass_timing"),
    text:
      channels.length > 1
        ? $t("room_correction.about.also.bass_timing_text", {
            left: before[0],
            right: before[1],
            ...values,
          })
        : $t("room_correction.about.also.bass_timing_text_single", {
            before: before[0],
            ...values,
          }),
    channels,
    status: $t(
      corrected
        ? "room_correction.about.corrected"
        : "room_correction.about.also.optional",
    ),
    corrected,
  };
}

function balanceFinding(
  centering: RoomCorrectionCentering | null,
  seat: boolean,
): AlsoFound | null {
  if (!centering) return null;
  const level = Math.abs(centering.level_db);
  const arrival = Math.abs(centering.delay_ms);
  const louderShown = level >= BALANCE_MIN_DB;
  // only a seat measurement has one distance to both speakers that the correction can match
  const arrivalShown = centering.delay_applied && arrival >= ARRIVAL_MIN_MS;
  if (!louderShown && !arrivalShown) return null;
  const louder = centering.level_db > 0 ? "FR" : "FL";
  // FR arrives later when the delay is positive
  const earlier = centering.delay_ms > 0 ? "FL" : "FR";
  const lines: string[] = [];
  if (louderShown) {
    lines.push(
      $t(
        seat
          ? "room_correction.about.also.louder_text_corrected"
          : "room_correction.about.also.louder_text",
        { db: localNumber(level, 1) },
      ),
    );
  }
  if (arrivalShown) {
    lines.push(
      $t("room_correction.about.also.arrival_text", {
        speaker: speakerName(earlier),
        ms: localNumber(arrival, 2),
        other: speakerName(earlier === "FL" ? "FR" : "FL"),
      }),
    );
  }
  const corrected = !louderShown || seat;
  return {
    key: "balance",
    title: louderShown
      ? $t("room_correction.about.also.louder", {
          speaker: speakerName(louder),
        })
      : $t("room_correction.about.also.arrival", {
          speaker: speakerName(earlier),
        }),
    text: lines.join(" "),
    channels: louderShown ? [louder] : [earlier],
    status: $t(
      corrected
        ? "room_correction.about.corrected"
        : "room_correction.about.not_corrected",
    ),
    corrected,
  };
}
