<template>
  <div
    class="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive"
  >
    <TriangleAlert class="size-5 shrink-0" />
    <div class="min-w-0 flex-1">
      <div class="font-semibold">
        {{ $t("settings.provider_requires_attention") }}
      </div>
      <!-- markdown: a retirement message links to the replacement add-on -->
      <MarkdownText
        class="mt-0.5 text-sm opacity-90"
        :text="
          config.last_error?.message ||
          $t('settings.provider_status_auth_required')
        "
      />
      <div class="mt-3 flex flex-wrap gap-2">
        <!-- incompatible: nothing to fix, offer to remove the provider -->
        <Button
          v-if="config.status === ProviderStatus.INCOMPATIBLE"
          size="sm"
          variant="destructive"
          @click="emit('remove')"
        >
          <Trash2 class="size-4" />
          {{ $t("settings.remove_provider") }}
        </Button>
        <template v-else>
          <!-- auth required / error: relaunch the setup (reconfigure) flow -->
          <Button
            v-if="canReconfigureSource(config)"
            size="sm"
            variant="destructive"
            @click="emit('reconfigure')"
          >
            <Wrench class="size-4" />
            {{ $t("settings.reconfigure") }}
          </Button>
          <!-- error: also offer a plain reload -->
          <Button
            v-if="config.status === ProviderStatus.ERROR"
            size="sm"
            variant="outline"
            @click="emit('reload')"
          >
            <RotateCw class="size-4" />
            {{ $t("settings.reload") }}
          </Button>
        </template>
        <Button
          size="sm"
          variant="outline"
          data-testid="provider-error-troubleshoot"
          @click="emit('troubleshoot')"
        >
          <Toolbox class="size-4" />
          {{ $t("settings.troubleshoot") }}
        </Button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import MarkdownText from "@/components/MarkdownText.vue";
import { Button } from "@/components/ui/button";
import { canReconfigureSource } from "@/helpers/provider_permissions";
import { type ProviderConfig, ProviderStatus } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { RotateCw, Toolbox, Trash2, TriangleAlert, Wrench } from "@lucide/vue";

/**
 * Says why a provider needs attention, with the actions that can solve it.
 */
defineProps<{
  config: ProviderConfig;
}>();

const emit = defineEmits<{
  remove: [];
  reconfigure: [];
  reload: [];
  troubleshoot: [];
}>();
</script>
