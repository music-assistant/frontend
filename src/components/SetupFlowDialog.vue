<template>
  <Dialog :open="open" @update:open="onOpenChange">
    <DialogContent
      class="flex max-h-[85vh] flex-col gap-0 p-0 sm:max-w-[560px]"
      @escape-key-down="onGuardedClose"
      @pointer-down-outside="onGuardedClose"
      @interact-outside="onGuardedClose"
    >
      <!-- Header -->
      <DialogHeader
        class="flex-row items-center gap-3 border-b px-5 py-4 pr-12 text-left"
      >
        <span class="flex shrink-0 items-center justify-center">
          <ProviderIcon v-if="iconDomain" :domain="iconDomain" :size="32" />
          <Toolbox v-else-if="launch?.kind === 'troubleshoot'" :size="28" />
          <Settings2 v-else :size="28" />
        </span>
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <DialogTitle class="truncate">{{ flowTitle }}</DialogTitle>
          <DialogDescription
            v-if="stepTitle"
            class="text-foreground line-clamp-2 font-medium"
          >
            {{ stepTitle }}
          </DialogDescription>
        </div>
      </DialogHeader>

      <!-- Body -->
      <div
        ref="bodyRef"
        class="min-h-[120px] flex-1 overflow-y-auto px-5 py-5"
        @mousedown="keepFocusInField"
        @blur.capture="ignorePressOnText"
      >
        <Alert
          v-if="dependencyNotice"
          variant="info"
          class="mb-4"
          data-testid="setup-flow-dependency-notice"
        >
          <Info />
          <AlertDescription class="text-current">
            {{ dependencyNotice }}
          </AlertDescription>
        </Alert>

        <!-- Starting / loading state (no step yet) -->
        <div v-if="!step" class="flex items-center justify-center py-8">
          <Spinner class="text-primary size-11" />
        </div>

        <!-- FORM step -->
        <template v-else-if="step.type === FlowStepType.FORM">
          <!-- step text often carries a URL or key to copy; global.css disables selection -->
          <MarkdownText
            v-if="step.description"
            :text="step.description"
            class="text-muted-foreground mb-4 text-sm leading-relaxed select-text [&_*]:select-text"
          />

          <!-- base (non-field) error -->
          <Alert
            v-if="step.errors && step.errors.base"
            variant="destructive"
            class="mb-4"
          >
            <AlertDescription>{{ step.errors.base }}</AlertDescription>
          </Alert>

          <div
            v-if="step.copy_text"
            class="mb-4 flex w-full max-w-full items-center gap-2 rounded-md border px-3 py-2"
          >
            <code class="min-w-0 flex-1 break-words font-mono text-sm">{{
              step.copy_text
            }}</code>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              class="shrink-0"
              :aria-label="$t('settings.setup_flow.copy')"
              :title="$t('settings.setup_flow.copy')"
              data-keep-focus
              @click="copyExternalText"
            >
              <Copy :size="16" />
            </Button>
          </div>

          <form ref="formRef" @submit.prevent="submit">
            <ConfigEntryRow
              v-for="entry in visibleFormEntries"
              :key="entry.key"
              :conf-entry="entry"
              :show-password-values="showPasswordValues"
              :disabled="busy || isDisabled(entry)"
              :error="step.errors?.[entry.key]"
              inline-help
              @update:value="onValueUpdate(entry, $event)"
              @toggle-password="showPasswordValues = !showPasswordValues"
            />
            <!-- enables implicit (Enter) submission on multi-field forms -->
            <button
              type="submit"
              class="sr-only"
              tabindex="-1"
              aria-hidden="true"
            ></button>
          </form>
        </template>

        <!-- EXTERNAL step -->
        <template v-else-if="step.type === FlowStepType.EXTERNAL">
          <MarkdownText
            :text="
              step.description ??
              $t('settings.setup_flow.external_default_text')
            "
            class="text-muted-foreground mb-4 text-sm leading-relaxed select-text [&_*]:select-text"
          />
          <div
            class="flex w-full flex-col items-center justify-center gap-4 py-3 text-center"
          >
            <div
              v-if="step.copy_text"
              class="flex w-full max-w-full items-center gap-2 rounded-md border px-3 py-2"
            >
              <code class="min-w-0 flex-1 break-words font-mono text-sm">{{
                step.copy_text
              }}</code>
              <Button
                variant="ghost"
                size="icon"
                class="shrink-0"
                :aria-label="$t('settings.setup_flow.copy')"
                :title="$t('settings.setup_flow.copy')"
                @click="copyExternalText"
              >
                <Copy :size="16" />
              </Button>
            </div>
            <Button size="lg" @click="openExternal">
              <ExternalLink class="size-4.5" />
              {{ $t("settings.setup_flow.open_external") }}
            </Button>
            <div
              v-if="externalHost"
              class="text-muted-foreground flex items-center gap-1.5 text-xs"
            >
              <ShieldCheck :size="13" />
              <span>{{
                $t("settings.setup_flow.external_host", [externalHost])
              }}</span>
            </div>
            <div class="text-muted-foreground flex items-center gap-2 text-sm">
              <Spinner class="size-4.5" />
              <span>{{ $t("settings.setup_flow.external_waiting") }}</span>
            </div>
            <a
              class="text-primary text-sm hover:underline"
              :href="step.url || '#'"
              target="_blank"
              rel="noopener"
              >{{ $t("settings.setup_flow.external_fallback") }}</a
            >
          </div>
        </template>

        <!-- PROGRESS step -->
        <template v-else-if="step.type === FlowStepType.PROGRESS">
          <MarkdownText
            v-if="step.description"
            :text="step.description"
            class="text-muted-foreground mb-4 text-sm leading-relaxed select-text [&_*]:select-text"
          />
          <div
            class="flex w-full flex-col items-center justify-center gap-4 py-3 text-center"
          >
            <img
              v-if="isEmbeddedImage(step.image)"
              :src="step.image"
              alt=""
              class="max-h-[220px] max-w-[220px] rounded-lg"
              loading="lazy"
            />
            <Spinner
              v-if="step.progress === null || step.progress === undefined"
              class="text-primary size-13"
            />
            <Progress
              v-else
              :model-value="(step.progress || 0) * 100"
              class="w-full max-w-[320px]"
            />
            <MarkdownText
              v-if="step.progress_text"
              :text="step.progress_text"
              class="text-muted-foreground w-full text-sm leading-relaxed select-text [&_*]:select-text"
            />
          </div>
        </template>

        <!-- FINISH step -->
        <template v-else-if="step.type === FlowStepType.FINISH">
          <div
            class="flex flex-col items-center justify-center gap-3 py-3 text-center"
          >
            <span
              v-if="finishedWithSuccess"
              class="flex size-[72px] items-center justify-center rounded-full bg-green-500/15 text-green-600 dark:text-green-500"
            >
              <CircleCheck :size="40" />
            </span>
            <!-- an ending that changed nothing gets a neutral icon -->
            <span
              v-else
              class="bg-muted text-muted-foreground flex size-[72px] items-center justify-center rounded-full"
            >
              <LifeBuoy v-if="problemReport" :size="40" />
              <Info v-else :size="40" />
            </span>
            <h3 class="text-base font-semibold">
              {{ step.title ?? $t("settings.setup_flow.success_title") }}
            </h3>
            <MarkdownText
              v-if="step.description"
              :text="step.description"
              class="text-muted-foreground w-full text-sm leading-relaxed select-text [&_*]:select-text"
            />
            <SetupFlowProblemReport
              v-if="problemReport"
              :domain="problemReport.domain ?? ''"
              :summary="problemReport.summary ?? ''"
              :details="problemReport.details ?? ''"
              :description="problemReport.description ?? ''"
              :ai-analysis="problemReport.ai_analysis ?? ''"
              class="mt-2"
            />
          </div>
          <section
            v-if="dependents.length"
            class="mt-4 flex flex-col gap-2"
            data-testid="setup-flow-dependents"
          >
            <h4 class="text-sm font-medium">
              {{ $t("settings.setup_flow.dependents_title", [providerName]) }}
            </h4>
            <ItemGroup class="gap-2">
              <Item
                v-for="dependent in dependents"
                :key="dependent.domain"
                variant="outline"
                size="sm"
              >
                <ItemMedia>
                  <ProviderIcon :domain="dependent.domain" :size="32" />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{{ dependent.name }}</ItemTitle>
                  <ItemDescription>{{ dependent.description }}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button
                    variant="outline"
                    size="sm"
                    :aria-label="
                      $t('settings.catalog.add_named', { name: dependent.name })
                    "
                    data-testid="setup-flow-add-dependent"
                    @click="addDependent(dependent.domain)"
                  >
                    <Plus class="size-4" aria-hidden="true" />
                    {{ $t("add") }}
                  </Button>
                </ItemActions>
              </Item>
            </ItemGroup>
          </section>
        </template>

        <!-- ABORT step -->
        <template v-else-if="step.type === FlowStepType.ABORT">
          <div
            class="flex flex-col items-center justify-center gap-3 py-3 text-center"
          >
            <span
              v-if="isSessionEnded"
              class="bg-muted text-muted-foreground flex size-[72px] items-center justify-center rounded-full"
            >
              <Info :size="40" />
            </span>
            <span
              v-else
              class="flex size-[72px] items-center justify-center rounded-full bg-yellow-500/15 text-yellow-600 dark:text-yellow-400"
            >
              <TriangleAlert :size="40" />
            </span>
            <h3 class="text-base font-semibold">
              {{
                step.title ??
                (isSessionEnded
                  ? $t("settings.setup_flow.session_ended_title")
                  : $t("settings.setup_flow.aborted_title"))
              }}
            </h3>
            <MarkdownText
              :text="step.reason || $t('settings.setup_flow.aborted_text')"
              class="text-muted-foreground w-full text-sm leading-relaxed select-text [&_*]:select-text"
            />
          </div>
        </template>

        <SetupFlowDocsLink
          v-if="documentedDomain"
          :domain="documentedDomain"
          class="mt-4"
        />
      </div>

      <!-- Actions -->
      <DialogFooter v-if="step" class="border-t px-4 py-3 sm:items-center">
        <!-- the footer stacks in reverse on a phone; order-last keeps this above the buttons -->
        <div
          v-if="hasTuckedAway || countdownText"
          class="mr-auto flex items-center gap-3 max-sm:order-last"
        >
          <!-- a press leaves the focus in the field: leaving it can show its error, which
               moves the button from under the pointer -->
          <Button
            v-if="hasTuckedAway"
            type="button"
            variant="link"
            size="sm"
            class="text-muted-foreground hover:text-foreground px-1 font-normal"
            :disabled="busy"
            data-testid="setup-flow-advanced"
            @mousedown.prevent
            @click="showAdvanced"
          >
            {{ $t("settings.advanced") }}
          </Button>
          <div
            v-if="countdownText"
            class="text-muted-foreground flex items-center gap-1.5 text-xs"
          >
            <Clock :size="14" />
            <span>{{ countdownText }}</span>
          </div>
        </div>

        <template v-if="step.type === FlowStepType.FORM">
          <Button variant="ghost" :disabled="busy" @click="close()">
            {{ $t("cancel") }}
          </Button>
          <!-- a step that submits on pick has nothing left to confirm -->
          <Button
            v-if="!autoAdvanceEntry"
            :disabled="!canSubmit"
            :loading="busy"
            @click="submit"
          >
            {{
              step.last_step
                ? $t("settings.setup_flow.finish")
                : $t("settings.setup_flow.next")
            }}
          </Button>
          <div
            v-else-if="busy"
            class="flex h-9 items-center justify-center px-4"
          >
            <Spinner class="size-4" />
          </div>
        </template>

        <template
          v-else-if="
            step.type === FlowStepType.EXTERNAL ||
            step.type === FlowStepType.PROGRESS
          "
        >
          <Button variant="ghost" @click="close()">{{ $t("cancel") }}</Button>
        </template>

        <template v-else-if="step.type === FlowStepType.FINISH">
          <Button
            v-if="canOpenInstanceSettings"
            variant="ghost"
            @click="openInstanceSettings"
          >
            {{ $t("settings.setup_flow.open_settings") }}
          </Button>
          <Button @click="close(false)">
            {{ $t("settings.setup_flow.done") }}
          </Button>
        </template>

        <template v-else-if="step.type === FlowStepType.ABORT">
          <Button @click="close(false)">{{ $t("close") }}</Button>
        </template>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import MarkdownText from "@/components/MarkdownText.vue";
import ProviderIcon from "@/components/ProviderIcon.vue";
import SetupFlowDocsLink from "@/components/SetupFlowDocsLink.vue";
import SetupFlowProblemReport from "@/components/SetupFlowProblemReport.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { serverNow } from "@/composables/useServerTime";
import { useStepAdvancedEntries } from "@/composables/useStepAdvancedEntries";
import { copyToClipboard, isEmbeddedImage } from "@/helpers/utils";
import { getAddableDependents } from "@/helpers/provider_add";
import { embeddedProviderDomain } from "@/helpers/provider_domain";
import { getMicrophoneBlock } from "@/helpers/sendspin-sync/microphone";
import { isInVuetifyOverlay } from "@/helpers/vuetify_overlay";
import {
  allRequiredValuesPresent,
  isEntryDisabled,
  NON_INTERACTIVE_ENTRY_TYPES,
  VALUELESS_ENTRY_TYPES,
} from "@/helpers/config_entry_ui";
import { api, ConnectionState } from "@/plugins/api";
import {
  type ConfigEntry,
  ConfigEntryType,
  type ConfigValueType,
  FlowStepType,
  type ProviderManifest,
  REPORT_ISSUE_STEP_ID,
  SECURE_STRING_SUBSTITUTE,
  SILENT_FINISH_STEP_ID,
  type SetupFlowStep,
  TROUBLESHOOT_FIXED_STEP_IDS,
  TROUBLESHOOT_RECONFIGURE_STEP_ID,
  TROUBLESHOOT_SENDSPIN_SYNC_STEP_ID,
} from "@/plugins/api/interfaces";
import { eventbus, type SetupFlowDialogEvent } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import {
  CircleCheck,
  Clock,
  Copy,
  ExternalLink,
  Info,
  LifeBuoy,
  Plus,
  Settings2,
  ShieldCheck,
  Toolbox,
  TriangleAlert,
} from "@lucide/vue";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { START_LOCATION, useRouter } from "vue-router";
import { toast } from "vue-sonner";
import ConfigEntryRow from "@/views/settings/ConfigEntryRow.vue";

const router = useRouter();

const open = ref(false);
const busy = ref(false);
const step = ref<SetupFlowStep | null>(null);
const launch = ref<SetupFlowDialogEvent | null>(null);
const formEntries = ref<ConfigEntry[]>([]);
const showPasswordValues = ref(false);
// the providers that depend on the one just set up and can be added next
const dependents = ref<ProviderManifest[]>([]);
// on the server's clock, since the step's `expires_at` is a server timestamp
const now = ref(serverNow());

const bodyRef = ref<HTMLElement | null>(null);
const formRef = ref<HTMLFormElement | null>(null);

const { hasTuckedAway, isTuckedAway, revealAdvanced, tuckAdvancedAway } =
  useStepAdvancedEntries(formEntries, () => step.value?.errors);

// monotonically increasing launch token; guards async step application
let launchSeq = 0;
// bumped whenever the dialog moves to another step; guards a late response from
// overwriting a newer step that a push update already applied (flow_id alone
// never changes mid-flow, so it can't be used for that)
let stepSeq = 0;
let completionNotified = false;
// values the launch asked for in the first form step, cleared once that step is built
let initialValues: Record<string, ConfigValueType> | null = null;

let unsubscribeFlow: (() => void) | null = null;
let countdownTimer: ReturnType<typeof setInterval> | null = null;
// one-shot guard so an expired step triggers a single reconcile fetch
let expiryReconciledFor: string | null = null;

// step_id of the abort step this dialog synthesizes when the flow is gone after a
// reconnect; the double underscores keep it out of reach of server-sent slugs
const SESSION_ENDED_STEP_ID = "__session_ended__";

// what takes the focus in any kind of field
const FOCUSABLE_FIELD =
  "input:not([type=hidden], :disabled), textarea:not(:disabled), button:not(:disabled), [tabindex='0']";

const DOCUMENTED_STEP_TYPES = [
  FlowStepType.FORM,
  FlowStepType.EXTERNAL,
  FlowStepType.ABORT,
];

// terminal steps: closing them must not abort (the flow already ended server-side)
const isTerminal = computed(
  () =>
    step.value?.type === FlowStepType.FINISH ||
    step.value?.type === FlowStepType.ABORT,
);

// the synthesized abort is not a failure (the flow may well have completed while we
// were disconnected), so it gets neutral wording and styling instead of a warning
const isSessionEnded = computed(
  () =>
    step.value?.type === FlowStepType.ABORT &&
    step.value?.step_id === SESSION_ENDED_STEP_ID,
);

// while awaiting a submit response the dialog can't be dismissed accidentally
const isBusyStep = computed(() => busy.value);

const iconDomain = computed(() => {
  if (!launch.value) return undefined;
  if (launch.value.kind === "provider") return launch.value.domain;
  if (launch.value.kind === "reconfigure")
    return instanceDomain(launch.value.instanceId);
  if (launch.value.kind === "troubleshoot" && launch.value.instanceId) {
    return instanceDomain(launch.value.instanceId);
  }
  const playerId = launch.value.playerId;
  const playerProvider = playerId ? api.players[playerId]?.provider : undefined;
  return playerProvider
    ? api.getProviderManifest(playerProvider)?.domain
    : undefined;
});

// the provider whose documentation helps with the step, on the steps the user acts on
// or got stuck at; the troubleshooter gives directions of its own
const documentedDomain = computed(() =>
  launch.value?.kind !== "troubleshoot" &&
  step.value &&
  DOCUMENTED_STEP_TYPES.includes(step.value.type)
    ? iconDomain.value
    : undefined,
);

// the name of the provider a provider flow sets up
const providerName = computed(() =>
  launch.value?.kind === "provider" ? manifestName(launch.value.domain) : "",
);

// names what the flow is setting up; heads the dialog for every step
const flowTitle = computed(() => {
  if (!launch.value) return "";
  if (launch.value.kind === "provider") {
    return $t("settings.setup_flow.setup_title", [providerName.value]);
  }
  // neither instance nor player is guaranteed to be in the store; both fall
  // back to an unnamed title
  if (launch.value.kind === "reconfigure") {
    const name =
      launch.value.name || api.providers[launch.value.instanceId]?.name;
    return name
      ? $t("settings.setup_flow.reconfigure_title", [name])
      : $t("settings.reconfigure");
  }
  if (launch.value.kind === "troubleshoot") {
    const { playerId, instanceId } = launch.value;
    const name = playerId
      ? api.players[playerId]?.name
      : instanceId && (launch.value.name || api.providers[instanceId]?.name);
    return name
      ? $t("settings.setup_flow.troubleshoot_title", [name])
      : $t("settings.troubleshoot");
  }
  const player = api.players[launch.value.playerId];
  return player
    ? $t("settings.setup_flow.setup_title", [player.name])
    : $t("settings.setup_flow.setup_player_title");
});

// the step's own title, shown under the flow title unless it repeats it. The finish and
// abort screens keep theirs next to their status icon
const stepTitle = computed(() => {
  let title = "";
  if (
    step.value?.type === FlowStepType.FORM ||
    step.value?.type === FlowStepType.PROGRESS
  ) {
    title = step.value.title || "";
  }
  if (step.value?.type === FlowStepType.EXTERNAL) {
    title =
      step.value.title ?? $t("settings.setup_flow.external_default_title");
  }
  return title === flowTitle.value ? "" : title;
});

const visibleFormEntries = computed(() =>
  formEntries.value.filter(
    (entry) =>
      !entry.hidden &&
      !isTuckedAway(entry) &&
      // an unmet dependency can only be expressed by hiding these types
      !(NON_INTERACTIVE_ENTRY_TYPES.includes(entry.type) && isDisabled(entry)),
  ),
);

const canSubmit = computed(
  () => !busy.value && allRequiredValuesPresent(formEntries.value),
);

// A step whose only field is a required list of options has nothing else to
// fill in, so picking one submits it.
const autoAdvanceEntry = computed(() => {
  const interactive = visibleFormEntries.value.filter(
    (entry) => !NON_INTERACTIVE_ENTRY_TYPES.includes(entry.type),
  );
  if (interactive.length !== 1) return undefined;
  const entry = interactive[0];
  const isExpandedChoice =
    entry.options.length > 0 && entry.expanded_options && !entry.multi_value;
  return entry.required && isExpandedChoice ? entry : undefined;
});

// the troubleshooter ends with the problem to report when nothing helps
const problemReport = computed(() =>
  launch.value?.kind === "troubleshoot" &&
  step.value?.type === FlowStepType.FINISH &&
  step.value.step_id === REPORT_ISSUE_STEP_ID
    ? step.value.result
    : undefined,
);

// a setup always succeeds once it finishes; the troubleshooter only where it fixed
// something, its other endings explain how things stand
const finishedWithSuccess = computed(
  () =>
    launch.value?.kind !== "troubleshoot" ||
    TROUBLESHOOT_FIXED_STEP_IDS.includes(step.value?.step_id ?? ""),
);

// why a flow sets up another provider than the one the user picked
const dependencyNotice = computed(() => {
  if (launch.value?.kind !== "provider" || isTerminal.value) return "";
  const { continueWith } = launch.value;
  return continueWith
    ? $t("settings.setup_flow.dependency_first", [
        manifestName(continueWith.domain),
        providerName.value,
      ])
    : "";
});

const canOpenInstanceSettings = computed(
  () => launch.value?.kind === "provider" && !!step.value?.result?.instance_id,
);

const countdownRemaining = computed(() => {
  const expiresAt = step.value?.expires_at;
  if (!expiresAt) return null;
  return Math.max(0, Math.round(expiresAt - now.value));
});

const countdownText = computed(() => {
  if (countdownRemaining.value === null) return "";
  const mins = Math.floor(countdownRemaining.value / 60);
  const secs = countdownRemaining.value % 60;
  const formatted = `${mins}:${secs.toString().padStart(2, "0")}`;
  return $t("settings.setup_flow.expires_in", [formatted]);
});

onMounted(() => {
  eventbus.on("setupFlowDialog", onLaunch);
});

// a link inside a step that opens another page in the same tab has taken the
// user away from the flow, so it ends instead of covering that page
const removeRouteGuard = router.afterEach((to, from, failure) => {
  if (failure || !open.value || from === START_LOCATION) return;
  if (to.path !== from.path) close();
});

onBeforeUnmount(() => {
  eventbus.off("setupFlowDialog", onLaunch);
  removeRouteGuard();
  cleanupFlow();
  stopCountdown();
});

// re-sync the current step after a websocket drop. CONNECTED fires before the
// connection is (re)authenticated, so a fetch on that signal would be rejected
// and wrongly present a still-alive flow as aborted - wait for AUTHENTICATED.
watch(
  () => api.state.value,
  (state, prev) => {
    if (
      state === ConnectionState.AUTHENTICATED &&
      prev !== ConnectionState.AUTHENTICATED
    ) {
      reconcileFlow();
    }
  },
);

// the countdown ticker only needs to run while the dialog is open
watch(open, (isOpen) => (isOpen ? startCountdown() : stopCountdown()));

// when a step's deadline elapses the server pushes the follow-up step; fetch
// once as a safety net so a missed push can't leave a stale form on screen
watch(countdownRemaining, (remaining) => {
  if (remaining !== 0 || !step.value || isTerminal.value) return;
  const key = `${step.value.flow_id}:${step.value.step_id}`;
  if (expiryReconciledFor === key) return;
  expiryReconciledFor = key;
  reconcileFlow();
});

function startCountdown() {
  now.value = serverNow();
  if (!countdownTimer) {
    countdownTimer = setInterval(() => {
      now.value = serverNow();
    }, 1000);
  }
}

function stopCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

async function onLaunch(evt: SetupFlowDialogEvent) {
  // starting a new flow replaces any currently open one
  if (open.value) close();
  // identity on launch.value cannot be used for staleness checks: the ref
  // proxy-wraps the stored event, so it never equals the raw evt again
  const seq = ++launchSeq;
  completionNotified = false;
  initialValues = evt.kind === "provider" ? (evt.initialValues ?? null) : null;
  launch.value = evt;
  step.value = null;
  busy.value = true;
  open.value = true;
  store.dialogActive = true;
  try {
    const firstStep = await startFlow(evt);
    // the dialog may have been closed (or relaunched) while the request ran
    if (!open.value || seq !== launchSeq) return;
    applyStep(firstStep);
  } catch (err) {
    toast.error(String(err));
    close();
  } finally {
    busy.value = false;
  }
}

function startFlow(evt: SetupFlowDialogEvent): Promise<SetupFlowStep> {
  if (evt.kind === "provider") return api.setupProvider(evt.domain);
  if (evt.kind === "reconfigure")
    return api.reconfigureProvider(evt.instanceId);
  if (evt.kind === "troubleshoot") {
    return api.troubleshoot({
      player_id: evt.playerId,
      instance_id: evt.instanceId,
      area: evt.area,
    });
  }
  return api.setupPlayer(evt.playerId);
}

function applyStep(newStep: SetupFlowStep) {
  const prevFlowId = step.value?.flow_id;
  const prevStepId = step.value?.step_id;
  const sameStep =
    prevFlowId === newStep.flow_id && prevStepId === newStep.step_id;
  // only a real step change invalidates in-flight requests: the same step being
  // re-served (reconcile, validation errors) must not discard their responses
  if (!sameStep) stepSeq++;
  step.value = newStep;

  // subscribe to push updates for non-terminal flows (external/progress advance this way)
  if (
    newStep.type !== FlowStepType.FINISH &&
    newStep.type !== FlowStepType.ABORT &&
    !unsubscribeFlow
  ) {
    unsubscribeFlow = api.subscribeSetupFlow(newStep.flow_id, applyPushedStep);
  }
  if (isTerminal.value && unsubscribeFlow) {
    unsubscribeFlow();
    unsubscribeFlow = null;
  }
  if (handOverToReconfigure(newStep)) return;
  if (handOverToSendspinSync(newStep)) return;
  if (isTerminal.value && !completionNotified && launch.value) {
    completionNotified = true;
    launch.value.onFlowEnded?.(newStep.type === FlowStepType.FINISH);
  }
  if (
    newStep.type === FlowStepType.FINISH &&
    launch.value?.kind === "provider"
  ) {
    if (continueWithDependent(launch.value)) return;
    void loadDependents(launch.value.domain);
  }

  // a silent finish (e.g. a one-click device approval) needs no success screen
  if (
    newStep.type === FlowStepType.FINISH &&
    newStep.step_id === SILENT_FINISH_STEP_ID
  ) {
    close(false);
    return;
  }

  if (newStep.type === FlowStepType.FORM) {
    // preserve typed values when the same form is re-served with validation errors
    buildForm(newStep, sameStep);
  } else {
    formEntries.value = [];
  }
  if (!sameStep) nextTick(startAtTop);
}

// show a new step from its top, where its text is. On a form, also move focus into it for
// keyboard/screen-reader users, without scrolling to it: the text can fill the whole dialog
function startAtTop() {
  if (bodyRef.value) bodyRef.value.scrollTop = 0;
  formRef.value
    ?.querySelector<HTMLElement>("input:not([type=hidden]), textarea")
    ?.focus({ preventScroll: true });
}

/**
 * Replace the troubleshooter with the reconfigure flow of the provider it hands over;
 * that flow reports to whoever launched the troubleshooter once it ends.
 *
 * @returns Whether the step handed over.
 */
function handOverToReconfigure(newStep: SetupFlowStep): boolean {
  const instanceId = newStep.result?.instance_id;
  if (
    launch.value?.kind !== "troubleshoot" ||
    newStep.type !== FlowStepType.FINISH ||
    newStep.step_id !== TROUBLESHOOT_RECONFIGURE_STEP_ID ||
    !instanceId
  ) {
    return false;
  }
  const { name, onFlowEnded } = launch.value;
  void onLaunch({
    kind: "reconfigure",
    instanceId,
    // the name the launch gave is that of the provider it started at
    name: launch.value.instanceId === instanceId ? name : undefined,
    onFlowEnded,
  });
  return true;
}

/**
 * Leave the troubleshooter for the Sendspin Sync page, which picks its own speakers;
 * whoever launched it hears that it finished, as on its other endings that save nothing.
 *
 * @returns Whether the step handed over.
 */
function handOverToSendspinSync(newStep: SetupFlowStep): boolean {
  if (
    launch.value?.kind !== "troubleshoot" ||
    newStep.type !== FlowStepType.FINISH ||
    newStep.step_id !== TROUBLESHOOT_SENDSPIN_SYNC_STEP_ID
  ) {
    return false;
  }
  if (!completionNotified) {
    completionNotified = true;
    launch.value.onFlowEnded?.(true);
  }
  close(false);
  void router.push({ name: "sendspin-sync" });
  return true;
}

/**
 * The answer to a step that offers Sendspin Sync next to one other option, where this
 * browser can not open a microphone: that other option, as nothing can be measured here.
 *
 * @returns The values to submit, undefined for a step that is shown to the user.
 */
function getSendspinSyncChoiceAnswer(
  candidate: SetupFlowStep,
): Record<string, ConfigValueType> | undefined {
  if (
    launch.value?.kind !== "troubleshoot" ||
    candidate.type !== FlowStepType.FORM ||
    getMicrophoneBlock() === null
  ) {
    return undefined;
  }
  for (const entry of candidate.entries) {
    const others = entry.options.filter(
      (option) => option.value !== TROUBLESHOOT_SENDSPIN_SYNC_STEP_ID,
    );
    if (entry.options.length === 2 && others.length === 1) {
      return { [entry.key]: others[0].value };
    }
  }
  return undefined;
}

function applyPushedStep(pushedStep: SetupFlowStep) {
  // the request that receives such a step answers it and applies what follows
  if (getSendspinSyncChoiceAnswer(pushedStep)) return;
  applyStep(pushedStep);
}

/**
 * Replace a finished provider flow with the setup flow of the provider the launch
 * continues with.
 *
 * @returns Whether the flow continued.
 */
function continueWithDependent(
  providerLaunch: Extract<SetupFlowDialogEvent, { kind: "provider" }>,
): boolean {
  const { continueWith } = providerLaunch;
  if (!continueWith) return false;
  void onLaunch({ kind: "provider", ...continueWith });
  return true;
}

// a late answer must not offer the dependents on a step the dialog moved past
async function loadDependents(domain: string) {
  const seq = stepSeq;
  try {
    const manifests = await getAddableDependents(domain);
    if (open.value && seq === stepSeq) dependents.value = manifests;
  } catch {
    // the api reports the failure itself; the finish screen stands without them
  }
}

function addDependent(domain: string) {
  void onLaunch({ kind: "provider", domain });
}

function buildForm(formStep: SetupFlowStep, preserveValues: boolean) {
  const previous: Record<string, ConfigValueType | undefined> = {};
  if (preserveValues) {
    for (const entry of formEntries.value) previous[entry.key] = entry.value;
  }
  // the first form step starts from the values the launch asked for; a key the step
  // has no entry for is left out, and a later step starts from what the server sends
  const launchValues = initialValues ?? {};
  initialValues = null;
  formEntries.value = formStep.entries.map((entry) => {
    const copy: ConfigEntry = { ...entry };
    if (preserveValues && entry.key in previous) {
      copy.value = previous[entry.key];
    } else if (entry.key in launchValues) {
      copy.value = launchValues[entry.key];
    } else if (copy.value === undefined || copy.value === null) {
      copy.value = copy.default_value;
    }
    return copy;
  });
  tuckAdvancedAway(preserveValues);
}

// bring what it reveals into view, as that can be anywhere in a step that scrolls. The
// button goes away, so when it had the focus that moves on to the first revealed field
async function showAdvanced(event: MouseEvent) {
  const form = formRef.value;
  if (!form) return;
  const hadFocus = document.activeElement === event.currentTarget;
  const shown = new Set(form.children);
  revealAdvanced();
  await nextTick();
  const revealed = [...form.children].filter((row) => !shown.has(row));
  revealed[0]?.scrollIntoView({ block: "nearest" });
  if (!hadFocus) return;
  revealed
    .map((row) => row.querySelector<HTMLElement>(FOCUSABLE_FIELD))
    .find((field) => field)
    ?.focus();
}

function onValueUpdate(entry: ConfigEntry, value: ConfigValueType) {
  entry.value = value;
  if (entry.key === autoAdvanceEntry.value?.key) {
    // submit() re-checks canSubmit, so the fresh value needs no validation here
    void submit();
  }
}

async function submit() {
  if (!step.value || !canSubmit.value) return;
  const values: Record<string, ConfigValueType> = {};
  for (const entry of formEntries.value) {
    if (VALUELESS_ENTRY_TYPES.includes(entry.type)) continue;
    let value = entry.value;
    if (value === undefined) value = null;
    // don't send back the obfuscated placeholder for unchanged secure strings
    if (
      entry.type === ConfigEntryType.SECURE_STRING &&
      value === SECURE_STRING_SUBSTITUTE
    ) {
      continue;
    }
    values[entry.key] = value ?? null;
  }
  busy.value = true;
  const flowId = step.value.flow_id;
  const seq = stepSeq;
  let pushedAhead = false;
  try {
    let nextStep = await api.submitSetupFlow(flowId, values);
    // where Sendspin Sync can not run, go straight on with the other option
    const answer = getSendspinSyncChoiceAnswer(nextStep);
    if (answer) nextStep = await api.submitSetupFlow(flowId, answer);
    // the dialog may have been closed, a new flow started, or a pushed update
    // already advanced us past this step while the request ran
    if (!open.value || step.value?.flow_id !== flowId) return;
    pushedAhead = seq !== stepSeq;
    if (!pushedAhead) applyStep(nextStep);
  } catch (err) {
    toast.error(String(err));
  } finally {
    busy.value = false;
    // the fields of a pushed step were disabled until now and could not take the focus
    if (pushedAhead) nextTick(startAtTop);
  }
}

// the host of the external step's URL, shown as a trust cue under the Open button
const externalHost = computed(() => {
  if (!step.value?.url) return null;
  try {
    return new URL(step.value.url).host;
  } catch {
    return null;
  }
});

function openExternal() {
  if (!step.value?.url) return;
  // iOS-safe: perform a programmatic anchor click within this user gesture
  // instead of window.open (which mobile browsers may block).
  const a = document.createElement("a");
  a.setAttribute("href", step.value.url);
  a.setAttribute("target", "_blank");
  a.setAttribute("rel", "noopener");
  a.click();
}

// a link or button that helps to fill the step in is no reason to leave the field: that
// can show its error, which also moves what is pressed from under the pointer
function keepFocusInField(event: MouseEvent) {
  const target = event.target as Element;
  if (target.closest("a, [data-keep-focus]")) event.preventDefault();
}

// pressing the text of the step, to select it, does not leave an empty field either;
// only the dialog itself can take the focus then
function ignorePressOnText(event: FocusEvent) {
  const field = event.target as HTMLInputElement;
  const next = event.relatedTarget as Element | null;
  const pressed = (event.currentTarget as Element).matches(":active");
  if (pressed && !field.value && (!next || next.contains(field))) {
    event.stopPropagation();
  }
}

async function copyExternalText() {
  const copyText = step.value?.copy_text;
  if (!copyText) return;
  if (await copyToClipboard(copyText)) {
    toast.success($t("settings.setup_flow.copy_success"));
  } else {
    toast.error($t("settings.setup_flow.copy_failed"));
  }
}

function openInstanceSettings() {
  const instanceId = step.value?.result?.instance_id;
  if (!instanceId) return;
  close(false);
  router.push(`/settings/editprovider/${instanceId}`);
}

function reconcileFlow() {
  // re-fetch the current step; if the flow is gone server-side, end the dialog neutrally
  if (!open.value || !step.value || isTerminal.value) return;
  const flowId = step.value.flow_id;
  const seq = stepSeq;
  api
    .getSetupFlow(flowId)
    .then((current) => {
      if (!open.value || seq !== stepSeq) return;
      applyStep(current);
    })
    .catch(() => {
      if (!open.value || seq !== stepSeq) return;
      cleanupFlow();
      applyStep({
        flow_id: flowId,
        step_id: SESSION_ENDED_STEP_ID,
        type: FlowStepType.ABORT,
        entries: [],
        errors: {},
        reason: $t("settings.setup_flow.session_ended_text"),
      });
    });
}

function onOpenChange(value: boolean) {
  if (!value) close();
}

// block accidental dismissal (escape / click-outside) while a submit is in flight;
// the explicit close button stays active, matching the previous behaviour
function onGuardedClose(event: Event) {
  if (isBusyStep.value) {
    event.preventDefault();
    return;
  }
  // Vuetify menus/overlays (e.g. a select dropdown or date picker inside a form
  // step) teleport OUTSIDE the dialog DOM, so Reka would treat interacting with
  // them as an outside click and dismiss the whole dialog. Keep it open when the
  // interaction lands inside a Vuetify overlay.
  if (isInVuetifyOverlay(event)) event.preventDefault();
}

function close(sendAbort = true) {
  if (sendAbort && step.value && !isTerminal.value && step.value.flow_id) {
    // fire-and-forget: cancel the running flow server-side
    api.abortSetupFlow(step.value.flow_id).catch(() => undefined);
  }
  open.value = false;
  store.dialogActive = false;
  cleanupFlow();
  // invalidate any in-flight request so it can't apply a step onto a relaunch
  stepSeq++;
  step.value = null;
  launch.value = null;
  initialValues = null;
  formEntries.value = [];
  dependents.value = [];
  busy.value = false;
  showPasswordValues.value = false;
}

function cleanupFlow() {
  if (unsubscribeFlow) {
    unsubscribeFlow();
    unsubscribeFlow = null;
  }
}

function isDisabled(entry: ConfigEntry): boolean {
  return isEntryDisabled(entry, formEntries.value);
}

// a provider that failed to load is not in the store, its id still names it
function instanceDomain(instanceId: string): string {
  return (
    api.providers[instanceId]?.domain ?? embeddedProviderDomain(instanceId)
  );
}

function manifestName(domain: string): string {
  return api.getProviderManifest(domain)?.name || domain;
}
</script>
