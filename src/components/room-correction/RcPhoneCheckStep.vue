<template>
  <div class="grid gap-6">
    <div class="grid gap-1">
      <h2 class="text-base font-semibold">
        {{ $t("room_correction.check.title") }}
      </h2>
      <p class="text-sm text-muted-foreground">
        {{ $t("room_correction.check.intro") }}
      </p>
    </div>
    <!-- the room noise bar takes the level's place while the room is quiet -->
    <RcMicStatus :session="session" :hide-level="!!quietLive" />
    <Button
      v-if="canStopCapture"
      variant="outline"
      size="sm"
      class="justify-self-start"
      @click="emit('stopComputer')"
    >
      {{ $t("room_correction.mic.use_another") }}
    </Button>
    <RcPosture :session="session" />
    <ul class="divide-y divide-border rounded-lg border" aria-live="polite">
      <li
        v-for="row in checkRows"
        :key="row.key"
        class="flex items-center gap-3 px-4 py-3 text-sm"
      >
        <Spinner v-if="row.status === 'running'" class="size-4" />
        <CircleCheck
          v-else-if="row.status === 'ok'"
          class="size-4 text-primary"
        />
        <CircleAlert
          v-else-if="row.status === 'failed'"
          class="size-4 text-warning"
        />
        <CircleMinus
          v-else-if="row.status === 'not_checked'"
          class="size-4 text-muted-foreground"
        />
        <Circle v-else class="size-4 text-muted-foreground" />
        <span class="flex-1 font-medium">{{ row.label }}</span>
        <span class="text-right text-muted-foreground">{{ row.detail }}</span>
      </li>
    </ul>
    <p
      v-if="session.state === 'phone_check'"
      class="text-sm text-muted-foreground"
    >
      {{ runningNote }}
    </p>
    <div v-if="quietLive && level !== null" class="grid gap-2">
      <RcLevelMeter
        :dbfs="level"
        :label="$t('room_correction.check.room_noise')"
        :limit-dbfs="quietLive.limit_dbfs"
      />
      <p
        v-if="quietLive.limit_dbfs !== null"
        class="text-xs text-muted-foreground"
      >
        {{ $t("room_correction.check.room_noise_limit") }}
      </p>
    </div>
    <RcIssueAlerts :issues="session.issues" :session="session" />
    <p v-if="refused && advice" class="flex gap-2 text-sm">
      <Lightbulb class="mt-0.5 size-4 shrink-0 text-warning" />
      {{ advice }}
    </p>
    <p v-if="session.can_continue_anyway" class="text-sm text-muted-foreground">
      {{ $t("room_correction.check.continue_anyway_note") }}
    </p>

    <RcActions>
      <template #start>
        <Button variant="outline" @click="emit('cancel')">
          {{ $t("cancel") }}
        </Button>
      </template>
      <Button
        v-if="session.can_continue_anyway"
        variant="secondary"
        :disabled="busy"
        @click="emit('continueAnyway')"
      >
        {{ $t("room_correction.continue_anyway") }}
      </Button>
      <Button
        v-if="refused"
        :loading="busy"
        :disabled="!session.can_start_level"
        @click="emit('tryAgain')"
      >
        <RotateCcw />
        {{ $t("room_correction.try_again") }}
      </Button>
    </RcActions>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import {
  Circle,
  CircleAlert,
  CircleCheck,
  CircleMinus,
  Lightbulb,
  RotateCcw,
} from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import {
  captureLevel,
  timeLeftText,
  volumeAdvice,
} from "@/helpers/room_correction_measuring";
import { $t } from "@/plugins/i18n";
import RcActions from "./RcActions.vue";
import RcIssueAlerts from "./RcIssueAlerts.vue";
import RcLevelMeter from "./RcLevelMeter.vue";
import RcMicStatus from "./RcMicStatus.vue";
import RcPosture from "./RcPosture.vue";

const props = defineProps<{
  session: RoomCorrectionSession;
  // this client records the session and can stop doing so
  canStopCapture: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{
  stopComputer: [];
  // back to the volume step, with its noise playing
  tryAgain: [];
  continueAnyway: [];
  cancel: [];
}>();

type CheckStatus = "pending" | "running" | "ok" | "failed" | "not_checked";
type CheckName = "quiet" | "level" | "self_test";
const CHECK_ORDER: CheckName[] = ["quiet", "level", "self_test"];

const level = computed(() => captureLevel(props.session));
// the check runs again after a refused spot too, when the user changed the volume
const refused = computed(
  () => props.session.state === "ready" || props.session.state === "spot_done",
);
const advice = computed(() => volumeAdvice(props.session));
// a slow speaker takes a while to start, which is no sign of a problem
const runningNote = computed(() =>
  [
    $t("room_correction.check.running_note"),
    timeLeftText(props.session.progress?.seconds_left ?? null),
  ]
    .filter(Boolean)
    .join(" "),
);
const quietLive = computed(() => props.session.checks.quiet_live ?? null);

function checkStatus(key: CheckName): CheckStatus {
  const check = props.session.checks[key];
  if (check) return check.ok ? "ok" : "failed";
  // the level step leaves the self test out when it could not check gain control
  if (key === "self_test" && props.session.checks.level) return "not_checked";
  const firstOpen = CHECK_ORDER.find((name) => !props.session.checks[name]);
  return props.session.state === "phone_check" && firstOpen === key
    ? "running"
    : "pending";
}

function statusText(status: CheckStatus): string {
  return $t(`room_correction.check.${status}`);
}

const checkRows = computed(() => {
  const { self_test: selfTest } = props.session.checks;
  return [
    {
      key: "quiet",
      label: $t("room_correction.check.quiet"),
      status: checkStatus("quiet"),
      detail: statusText(checkStatus("quiet")),
    },
    {
      key: "level",
      label: $t("room_correction.check.volume"),
      status: checkStatus("level"),
      detail: statusText(checkStatus("level")),
    },
    {
      key: "self_test",
      label: $t("room_correction.check.mic_test"),
      status: checkStatus("self_test"),
      detail:
        selfTest?.ok && selfTest.compensated
          ? $t("room_correction.check.compensated")
          : statusText(checkStatus("self_test")),
    },
  ];
});
</script>
