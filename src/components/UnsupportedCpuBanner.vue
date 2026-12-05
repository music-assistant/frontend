<template>
  <Alert
    v-if="api.serverInfo.value?.unsupported_cpu"
    variant="destructive"
    role="note"
  >
    <TriangleAlert />
    <AlertTitle>{{ $t("settings.unsupported_cpu_title") }}</AlertTitle>
    <AlertDescription>
      <p>{{ $t("settings.unsupported_cpu_description") }}</p>
    </AlertDescription>
  </Alert>
</template>

<script setup lang="ts">
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { api } from "@/plugins/api";
import { $t } from "@/plugins/i18n";
import { TriangleAlert } from "@lucide/vue";
</script>
