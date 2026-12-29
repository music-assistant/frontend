<template>
  <CardContent class="px-5 pb-5 max-sm:px-4 max-sm:pb-4">
    <p class="text-sm text-muted-foreground">
      {{ $t("room_correction.handover.not_available") }}
    </p>
  </CardContent>
</template>

<script setup lang="ts">
import { CardContent } from "@/components/ui/card";
</script>
