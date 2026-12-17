<template>
  <EyeOff
    class="shrink-0 text-muted-foreground"
    data-testid="player-hidden"
    :aria-label="$t('settings.player_hidden')"
    :title="$t('settings.player_hidden')"
  />
</template>

<script setup lang="ts">
import { $t } from "@/plugins/i18n";
import { EyeOff } from "@lucide/vue";
</script>
