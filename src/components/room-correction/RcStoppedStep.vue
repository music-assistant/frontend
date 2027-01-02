<template>
  <RcStatusPanel tone="warning" :icon="CircleAlert" :title="title">
    <RcIssueAlerts
      v-if="issues.length"
      class="w-full"
      :issues="issues"
      :session="session"
    />
    <Alert v-if="!issues.length || recordingsStay" variant="warning">
      <TriangleAlert />
      <AlertDescription>{{
        recordingsStay ? withKeptRecordings(message, session) : message
      }}</AlertDescription>
    </Alert>
  </RcStatusPanel>
  <!-- a session another device cancelled or replaced is not tried again from here -->
  <RcActions v-if="endedByAnotherDevice || !canTryAgain">
    <Button @click="emit('close')">
      {{ $t("close") }}
    </Button>
  </RcActions>
  <RcActions v-else>
    <template #start>
      <Button variant="outline" @click="emit('close')">
        {{ $t("close") }}
      </Button>
    </template>
    <Button @click="emit('tryAgain')">
      <RotateCcw />
      {{ $t("room_correction.try_again") }}
    </Button>
  </RcActions>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { CircleAlert, RotateCcw, TriangleAlert } from "@lucide/vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { withKeptRecordings } from "@/helpers/room_correction";
import { $t } from "@/plugins/i18n";
import RcActions from "./RcActions.vue";
import RcIssueAlerts from "./RcIssueAlerts.vue";
import RcStatusPanel from "./RcStatusPanel.vue";

const props = defineProps<{
  session: RoomCorrectionSession;
  message: string;
  // what the measurement recorded stays on the server
  recordingsStay: boolean;
  // a client that cannot record starts no measurement of its own
  canTryAgain: boolean;
}>();
const emit = defineEmits<{ close: []; tryAgain: [] }>();

const endedByAnotherDevice = computed(
  () =>
    props.session.state === "cancelled" &&
    (props.session.error === null || props.session.error === "replaced"),
);

const title = computed(() =>
  props.session.profile_id
    ? $t("room_correction.stopped_title_adjust")
    : $t("room_correction.stopped_title"),
);
// what made a failed step fail tells more than the session's error
const issues = computed(() =>
  props.session.state === "failed"
    ? props.session.issues.filter((issue) => issue.severity === "refuse")
    : [],
);
</script>
