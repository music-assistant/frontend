<template>
  <i18n-t
    :keypath="
      tap
        ? 'room_correction.handover.tap_hint'
        : 'room_correction.handover.scan_hint'
    "
    tag="p"
    scope="global"
    class="text-sm text-muted-foreground"
  >
    <a
      :href="getExternalLinkUrl(CAPABLE_APP_URL)"
      target="_blank"
      rel="noopener noreferrer"
      class="text-primary no-underline hover:underline"
    >
      {{ $t("room_correction.handover.capable_app_link") }}
    </a>
  </i18n-t>
</template>

<script setup lang="ts">
import { getExternalLinkUrl } from "@/helpers/utils";

defineProps<{ tap?: boolean }>();

const CAPABLE_APP_URL =
  "https://music-assistant.io/room-correction/#what-is-needed";
</script>
