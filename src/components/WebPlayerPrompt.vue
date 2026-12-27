<template>
  <section
    data-testid="web-player-prompt"
    class="flex flex-col gap-2 rounded-lg border border-dashed p-2"
    :aria-label="$t('play_on_this_device')"
  >
    <div class="flex min-w-0 items-center gap-3">
      <div
        class="bg-muted flex size-11 shrink-0 items-center justify-center rounded-md"
      >
        <component
          :is="DEVICE_TYPE_ICONS[store.deviceType]"
          class="size-6 opacity-80"
          aria-hidden="true"
        />
      </div>
      <div class="min-w-0 flex-1 py-0.5">
        <p class="truncate text-sm font-medium">
          {{ $t("play_on_this_device") }}
        </p>
        <p class="text-muted-foreground text-xs">
          {{ $t("player_select.web_player_prompt") }}
        </p>
      </div>
    </div>
    <div class="flex justify-end gap-2">
      <Button
        variant="ghost"
        size="sm"
        :disabled="enabling"
        @click="emit('decline')"
      >
        {{ $t("player_select.web_player_decline") }}
      </Button>
      <Button size="sm" :disabled="enabling" @click="emit('enable')">
        <Spinner v-if="enabling" />
        {{ $t("settings.enable") }}
      </Button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { DEVICE_TYPE_ICONS } from "@/helpers/icon";
import { store } from "@/plugins/store";

/**
 * The offer to play audio in this browser, for a user who has not answered it yet.
 */
defineProps<{
  /** The web player is starting up after the offer was accepted. */
  enabling: boolean;
}>();

const emit = defineEmits<{
  enable: [];
  decline: [];
}>();
</script>
