<template>
  <div v-if="alerts.length" class="grid gap-2">
    <Alert
      v-for="alert in alerts"
      :key="alert.message"
      :variant="ALERT_VARIANTS[alert.severity]"
    >
      <component :is="ICONS[alert.severity]" />
      <AlertDescription>{{ alert.message }}</AlertDescription>
    </Alert>
  </div>
</template>

<script setup lang="ts">
import { computed, type Component } from "vue";
import { Info, Lightbulb, RotateCcw } from "@lucide/vue";
import {
  Alert,
  AlertDescription,
  type AlertVariants,
} from "@/components/ui/alert";
import type {
  RoomCorrectionIssueSeverity,
  RoomCorrectionIssue,
  RoomCorrectionSession,
} from "@/composables/room-correction/types";
import { issueMessage } from "@/helpers/room_correction_measuring";

const props = defineProps<{
  issues: RoomCorrectionIssue[];
  session: RoomCorrectionSession;
}>();

// A refusal is advice on what to change, so it never looks like an error.
const ALERT_VARIANTS: Record<
  RoomCorrectionIssueSeverity,
  AlertVariants["variant"]
> = {
  info: "info",
  repeat: "info",
  refuse: "warning",
  unknown: "info",
};
const ICONS: Record<RoomCorrectionIssueSeverity, Component> = {
  info: Info,
  repeat: RotateCcw,
  refuse: Lightbulb,
  unknown: Info,
};

// the same issue on several speakers often has one text
const alerts = computed(() => {
  const unique = new Map<string, RoomCorrectionIssueSeverity>();
  for (const issue of props.issues) {
    unique.set(issueMessage(issue, props.session), issue.severity);
  }
  return [...unique].map(([message, severity]) => ({ message, severity }));
});
</script>
