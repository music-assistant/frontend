import { computed, ref, watch } from "vue";
import type {
  RoomCorrectionResult,
  RoomCorrectionSession,
  RoomCorrectionVariant,
} from "./types";

/** What the result step plays, picked on this device or on another one that shows the same session. */
export function useResultPreview(
  session: () => Pick<RoomCorrectionSession, "preview" | "error"> & {
    result: Pick<RoomCorrectionResult, "selected">;
  },
  send: (preview: RoomCorrectionVariant | null) => Promise<boolean>,
  // a version picked before while Off played, which the session does not know yet
  picked?: RoomCorrectionVariant | null,
) {
  const variant = ref(picked ?? session().result.selected);
  // null while not comparing, otherwise whether the correction plays
  const correctionOn = ref<boolean | null>(null);
  // previews this device sent that no session event has shown yet, oldest first
  let sent: (RoomCorrectionVariant | null)[] = [];
  // previews this device sent that the server has not answered yet
  const unanswered = ref<(RoomCorrectionVariant | null)[]>([]);
  // the session can show a pick before the player follows it, but answers only after
  const pending = computed(() => unanswered.value.length > 0);
  // the server refuses every preview then
  const grouped = computed(() => session().error === "grouped_player");

  async function sendPreview(value: RoomCorrectionVariant | null) {
    sent.push(value);
    unanswered.value.push(value);
    await send(value);
    // the server sends a command's events before its answer, so the session now shows what plays
    unanswered.value.splice(unanswered.value.indexOf(value), 1);
    if (!pending.value) showPreview(session().preview);
  }

  function setCorrection(on: boolean) {
    correctionOn.value = on;
    void sendPreview(on ? variant.value : "off");
  }

  function pickVariant(value: RoomCorrectionVariant) {
    variant.value = value;
    // while Off plays, the pick waits for On, as a preview of it would end Off
    if (correctionOn.value !== false && !grouped.value) void sendPreview(value);
  }

  // only a preview this device did not send changes what is shown, as its own picks show already
  function followPreview(preview: RoomCorrectionVariant | null) {
    const index = sent.indexOf(preview);
    if (index >= 0) sent.splice(0, index + 1);
    else showPreview(preview);
  }

  function showPreview(preview: RoomCorrectionVariant | null) {
    sent = [];
    if (preview === null || preview === "unknown") {
      correctionOn.value = null;
      return;
    }
    correctionOn.value = preview !== "off";
    if (preview !== "off") variant.value = preview;
  }

  followPreview(session().preview);
  watch(
    () => session().preview,
    () => followPreview(session().preview),
  );
  watch(
    () => session().result.selected,
    (selected) => {
      // the server selects the version of an older pick only once that one played
      if (!unanswered.value.includes(selected)) variant.value = selected;
    },
  );
  watch(grouped, (inGroup) => {
    // a version picked meanwhile was kept from the server
    if (!inGroup && variant.value !== session().result.selected) {
      pickVariant(variant.value);
    }
  });

  return {
    variant,
    correctionOn,
    pending,
    setCorrection,
    pickVariant,
  };
}
