<template>
  <div class="flex flex-col gap-6 p-6 max-md:gap-5 max-md:px-3 max-md:py-4">
    <SettingsPageHeader
      page="players"
      :title="$t(`${KEYS}.title`)"
      :description="$t(`${KEYS}.subtitle`)"
    >
      <template #icon>
        <SettingsIcon
          :icon="AudioLines"
          :color="headingColor"
          soft
          class="size-12 [&>svg]:size-6"
        />
      </template>
    </SettingsPageHeader>

    <!-- A void is the whole run gone, so it is announced and it replaces the
         flow rather than sitting above it. -->
    <Card v-if="phase === 'voided'" class="gap-4">
      <CardHeader role="status" aria-live="polite">
        <CardTitle class="text-destructive">
          {{ $t(`${KEYS}.void.${voidReason}.title`) }}
        </CardTitle>
        <CardDescription>
          {{ $t(`${KEYS}.void.${voidReason}.description`) }}
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <Button @click="startOver">
          <RotateCcw class="size-4" aria-hidden="true" />
          {{ $t(`${KEYS}.void.restart`) }}
        </Button>
      </CardFooter>
    </Card>

    <template v-else>
      <SendspinSyncSteps :current="currentStep" />

      <!-- Known before anything is tapped: a page served without a secure
           connection has no microphone to ask for, and finding that out from a
           failed start would cost the user the reason. -->
      <Alert v-if="microphoneBlock" variant="destructive">
        <TriangleAlert class="h-4 w-4" aria-hidden="true" />
        <AlertTitle>
          {{ $t(`${KEYS}.microphone_blocked.${microphoneBlock}.title`) }}
        </AlertTitle>
        <AlertDescription>
          {{ $t(`${KEYS}.microphone_blocked.${microphoneBlock}.description`) }}
        </AlertDescription>
      </Alert>

      <Alert v-else-if="openError" variant="destructive">
        <TriangleAlert class="h-4 w-4" aria-hidden="true" />
        <AlertTitle>
          {{ $t(`${KEYS}.microphone_failed.${microphoneFailure}.title`) }}
        </AlertTitle>
        <AlertDescription>
          {{ $t(`${KEYS}.microphone_failed.${microphoneFailure}.description`) }}
        </AlertDescription>
      </Alert>

      <!-- The server's own reason for refusing something, as it gave it. It is
           the only account there is of what went wrong, and nearly always
           something the user can put right where they stand. -->
      <Alert v-if="sessionProblem" variant="destructive" role="alert">
        <TriangleAlert class="h-4 w-4" aria-hidden="true" />
        <AlertTitle>
          {{ $t(`${KEYS}.problem.${sessionProblem.kind}.title`) }}
        </AlertTitle>
        <AlertDescription>
          {{
            sessionProblem.kind === "refused"
              ? sessionProblem.message
              : $t(`${KEYS}.problem.unreachable.description`)
          }}
        </AlertDescription>
      </Alert>

      <!-- The server holds one session at a time, so starting would be refused.
           Whoever is mid-walk gets to say so rather than be cut off silently,
           and ending their run from here takes a second, deliberate tap. -->
      <Alert v-if="phase === 'picking' && sessionState" variant="warning">
        <TriangleAlert class="h-4 w-4" aria-hidden="true" />
        <AlertTitle>{{ $t(`${KEYS}.in_progress.title`) }}</AlertTitle>
        <AlertDescription class="space-y-2">
          <p>{{ $t(`${KEYS}.in_progress.description`) }}</p>
          <Button
            size="sm"
            :variant="confirmingEnd ? 'destructive' : 'outline'"
            @click="endRunning"
          >
            {{
              $t(`${KEYS}.in_progress.${confirmingEnd ? "confirm" : "stop"}`)
            }}
          </Button>
        </AlertDescription>
      </Alert>

      <SendspinSyncPlayerPicker
        v-if="phase === 'picking'"
        v-model:selected="selected"
        :players="players"
        :disabled="busy || Boolean(sessionState)"
        :blocked="microphoneBlock !== null"
        :starting="starting"
        @start="start"
      />

      <template v-else>
        <!-- after an apply the results card holds the next steps -->
        <SendspinSyncWalk
          v-if="!applyResult"
          :players="players"
          :selected="selected"
          :visits="visits"
          :anchor="anchor"
          :needs-bracket="needsBracket"
          :needs-check="needsCheck"
          :disabled="phase === 'measuring'"
          :measuring="measuringPlayerId"
          :seconds-left="secondsLeft"
          :fit="fit"
          @measure="measureSpeaker"
          @clear="clearReadings"
          @stop="startOver"
        />

        <!-- Held back until the walk has nothing left to ask for: every speaker
             tried, and the first one measured a second time. Until then the
             panel could only say the run is not checked yet, in red, about a
             walk that is going exactly as it should. -->
        <SendspinSyncResults
          v-if="showResults && fit && verdict"
          :players="players"
          :selected="selected"
          :fit="fit"
          :loss="loss"
          :verdict="verdict"
          :apply-result="applyResult"
          :trustworthy="trustworthy"
          :anchor="anchor"
          :verifying="verifying"
          :disabled="busy || phase === 'measuring'"
          @apply="applyDelays"
          @verify="verify"
          @finish="startOver"
        />
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import SendspinSyncPlayerPicker from "@/components/sendspin-sync/SendspinSyncPlayerPicker.vue";
import SendspinSyncResults from "@/components/sendspin-sync/SendspinSyncResults.vue";
import SendspinSyncSteps from "@/components/sendspin-sync/SendspinSyncSteps.vue";
import SendspinSyncWalk from "@/components/sendspin-sync/SendspinSyncWalk.vue";
import SettingsIcon from "@/components/settings/SettingsIcon.vue";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useCalibrationRun } from "@/composables/sendspin-sync/useCalibrationRun";
import { useLiveEligiblePlayers } from "@/composables/sendspin-sync/useLiveEligiblePlayers";
import { getMicrophoneBlock } from "@/helpers/sendspin-sync/microphone";
import { settingsHeading } from "@/helpers/settings_sections";
import { $t } from "@/plugins/i18n";
import { AudioLines, RotateCcw, TriangleAlert } from "@lucide/vue";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import { toast } from "vue-sonner";

const KEYS = "providers.sendspin.calibration";

// the colour of the players section, which this page sits under
const headingColor = settingsHeading("players")?.color ?? "blue";

const {
  players,
  sessionState,
  sessionLost,
  sessionProblem,
  busy,
  phase,
  selected,
  visits,
  measuringPlayerId,
  secondsLeft,
  starting,
  verifying,
  anchor,
  needsBracket,
  needsCheck,
  remaining,
  fit,
  loss,
  verdict,
  trustworthy,
  applyResult,
  openError,
  loadPlayers,
  refresh,
  begin,
  measure,
  clearReadings,
  apply,
  verify,
  endAdopted,
  restart,
} = useCalibrationRun();

/** Whether the walk has nothing left to ask for, so the results can show. */
const showResults = computed(
  () =>
    Boolean(fit.value && verdict.value) &&
    remaining.value.length === 0 &&
    !needsBracket.value,
);

const currentStep = computed(() => {
  if (phase.value === "picking") return "pick";
  return showResults.value ? "results" : "measure";
});

const voidReason = computed(() => sessionLost.value ?? "suspended");

const microphoneBlock = getMicrophoneBlock();

/** Which of the reasons a microphone would not open the browser gave. */
const microphoneFailure = computed(() => {
  switch (openError.value) {
    case "NotAllowedError":
    case "SecurityError":
      return "refused";
    case "NotFoundError":
    case "NotReadableError":
    case "OverconstrainedError":
    case "NoAudioTrackError":
      return "no_device";
    default:
      return "other";
  }
});

/** True between the first tap on ending somebody's run and the second. */
const confirmingEnd = ref(false);

onMounted(async () => {
  await refresh();
  await loadPlayers();
});

useLiveEligiblePlayers(
  () => loadPlayers({ background: true }),
  computed(() => phase.value === "picking" && !starting.value),
);

// Leaving the page hands the speakers back. The session's own inactivity timeout
// is a backstop against a phone that vanished, not this flow's cleanup path.
onBeforeRouteLeave(async () => {
  await restart();
});

window.addEventListener("pagehide", onPageHide);
onBeforeUnmount(() => window.removeEventListener("pagehide", onPageHide));

function onPageHide(): void {
  void restart();
}

/**
 * Say in a toast why the command just sent did nothing.
 *
 * The alert at the top of the page stays as the standing account of it, but a
 * button far down the page that failed must not look like one that did nothing.
 */
function reportProblem(): void {
  const problem = sessionProblem.value;
  if (!problem) return;
  toast.error(
    problem.kind === "refused"
      ? problem.message
      : $t(`${KEYS}.problem.unreachable.title`),
  );
}

async function start(force: boolean): Promise<void> {
  if (await begin(force)) toast.success($t(`${KEYS}.toast.started`));
  else reportProblem();
}

async function measureSpeaker(
  playerId: string,
  replace: boolean,
): Promise<void> {
  await measure(playerId, replace);
  reportProblem();
}

/** Hand the run to the server, saying plainly whether anything was written. */
async function applyDelays(): Promise<void> {
  if (!(await apply())) {
    reportProblem();
    return;
  }
  const wrote = Object.keys(applyResult.value?.applied ?? {}).length > 0;
  toast.success($t(`${KEYS}.toast.${wrote ? "applied" : "manual"}`));
}

/** Say whether the speakers were given back, which only the server can do. */
function reportRelease(released: boolean): void {
  if (released) toast.success($t(`${KEYS}.toast.released`));
  else toast.error($t(`${KEYS}.toast.release_failed`));
}

/** Give the speakers back, clear the run, and offer the picker again. */
async function startOver(): Promise<void> {
  const released = await restart();
  await refresh();
  await loadPlayers();
  reportRelease(released);
}

/** End a run this page did not start, on the second of two taps. */
async function endRunning(): Promise<void> {
  if (!confirmingEnd.value) {
    confirmingEnd.value = true;
    return;
  }
  confirmingEnd.value = false;
  const released = await endAdopted();
  await refresh();
  await loadPlayers();
  reportRelease(released);
}
</script>
