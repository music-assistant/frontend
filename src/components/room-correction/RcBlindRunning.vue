<template>
  <p class="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
    {{ $t("room_correction.result.listen.preview_blind") }}
    <Button variant="link" size="sm" class="h-auto p-0" @click="emit('show')">
      {{ $t("room_correction.blind.show") }}
    </Button>
  </p>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { $t } from "@/plugins/i18n";

const emit = defineEmits<{ show: [] }>();
</script>
