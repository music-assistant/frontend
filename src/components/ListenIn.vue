<template>
  <div
    v-if="visible"
    class="listen-in min-w-0"
    :class="{ 'listen-in--active': isListeningIn }"
  >
    <div class="listen-in__row w-full min-w-0">
      <Headphones :size="20" class="listen-in__icon" aria-hidden="true" />
      <div class="listen-in__text min-w-0 overflow-hidden">
        <div class="listen-in__title-row min-w-0">
          <span class="listen-in__title block shrink-0 whitespace-nowrap">
            {{ title }}
          </span>
          <span
            :id="attributionId"
            :title="labels.poweredBy"
            class="listen-in__attribution min-w-0 truncate text-[0.625rem]"
          >
            {{ labels.poweredBy }}
          </span>
        </div>
        <span class="listen-in__desc block truncate">{{ description }}</span>
      </div>
      <Button
        v-if="mode === 'remote'"
        :variant="isListeningIn ? 'secondary' : 'default'"
        size="sm"
        :disabled="busy"
        :aria-describedby="attributionId"
        class="listen-in__action shrink-0"
        @click="isListeningIn ? disableListenIn() : enableListenIn()"
      >
        {{ isListeningIn ? labels.stop : labels.tap }}
      </Button>
      <Switch
        v-else
        :model-value="isListeningIn"
        :disabled="busy"
        :aria-label="title"
        :aria-describedby="attributionId"
        class="listen-in__action shrink-0"
        @update:model-value="onToggle"
      />
    </div>
  </div>
</template>

<script lang="ts">
import type { ListenInMode } from "@/composables/useListenIn";
import type { EventType } from "@/plugins/api/interfaces";

/** UI strings a host domain supplies to render the listen-in control. */
export interface ListenInLabels {
  title: string;
  titleActive: string;
  descriptionVenue: string;
  descriptionRemote: string;
  tap: string;
  stop: string;
  poweredBy: string;
  errorNoWebPlayer: string;
  errorListenIn: string;
  errorStopListenIn: string;
}

export interface ListenInProps {
  /** Command namespace, e.g. "party" or "music_quiz". */
  domain: string;
  /** Current experience mode; `undefined` hides the control. */
  mode?: ListenInMode;
  labels: ListenInLabels;
  /** Extra events that trigger a can_listen_in re-check (domain state changes). */
  recheckEvents?: EventType[];
  /** Optional server-error extractor passed through to useListenIn. */
  getErrorMessage?: (err: unknown, fallback: string) => string;
  /** Start listening when available until the guest explicitly opts out. */
  autoEnable?: boolean;
}
</script>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useListenIn } from "@/composables/useListenIn";
import { Headphones } from "@lucide/vue";
import { computed, ref, useId } from "vue";
import { toast } from "vue-sonner";

const props = defineProps<ListenInProps>();
const attributionId = useId();
const autoEnableSuppressed = ref(false);

const {
  canListenIn,
  isListeningIn,
  busy,
  shouldShowListenInToggle,
  enableListenIn: startListenIn,
  disableListenIn: stopListenIn,
  checkCanListenIn,
} = useListenIn({
  domain: props.domain,
  mode: () => props.mode,
  notifyError: (message) => toast.error(message),
  errorMessages: {
    noWebPlayer: props.labels.errorNoWebPlayer,
    listenIn: props.labels.errorListenIn,
    stopListenIn: props.labels.errorStopListenIn,
  },
  recheckEvents: props.recheckEvents,
  getErrorMessage: props.getErrorMessage,
  autoEnable: shouldAutoEnable,
});

// Remote mode keeps the control visible while listening so guests can stop.
const visible = computed(
  () => shouldShowListenInToggle.value || isListeningIn.value,
);

const title = computed(() =>
  isListeningIn.value ? props.labels.titleActive : props.labels.title,
);

const description = computed(() =>
  props.mode === "remote"
    ? props.labels.descriptionRemote
    : props.labels.descriptionVenue,
);

function onToggle(enabled: boolean) {
  if (enabled) enableListenIn();
  else disableListenIn();
}

async function enableListenIn() {
  if (!(await startListenIn())) return;
  autoEnableSuppressed.value = false;
}

async function disableListenIn() {
  autoEnableSuppressed.value = true;
  await stopListenIn();
}

/** Starts listening in when a gesture-driven auto-enable applies. */
async function requestAutoEnable() {
  if (
    props.mode !== "remote" ||
    autoEnableSuppressed.value ||
    isListeningIn.value ||
    busy.value
  ) {
    return;
  }
  // Availability rechecks are debounced, so it may not have settled yet
  if (!canListenIn.value) await checkCanListenIn();
  if (!canListenIn.value) return;
  await enableListenIn();
}

defineExpose({ busy, requestAutoEnable });

function shouldAutoEnable() {
  return (
    props.mode === "remote" && !!props.autoEnable && !autoEnableSuppressed.value
  );
}
</script>

<style scoped>
.listen-in {
  display: flex;
  padding: 0.6rem 0.9rem;
  margin-bottom: 1rem;
  border-radius: 12px;
  background: color-mix(in srgb, var(--primary) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--primary) 20%, transparent);
  flex-shrink: 0;
}

.listen-in__row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.listen-in--active {
  background: color-mix(in srgb, var(--primary) 16%, transparent);
  border-color: color-mix(in srgb, var(--primary) 40%, transparent);
}

.listen-in__icon {
  color: var(--primary);
  flex-shrink: 0;
}

.listen-in__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.listen-in__title-row {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
  min-width: 0;
}

.listen-in__title {
  font-weight: 600;
  font-size: 0.9rem;
}

.listen-in__attribution {
  color: color-mix(in srgb, var(--foreground) 55%, transparent);
  line-height: 1;
}

.listen-in__desc {
  font-size: 0.78rem;
  color: color-mix(in srgb, var(--foreground) 70%, transparent);
}
</style>
