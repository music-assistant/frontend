<template>
  <Card>
    <CardHeader :class="{ 'border-b': info.enabled }">
      <CardTitle>{{ $t("settings.remote_access_status") }}</CardTitle>
      <div class="text-base text-foreground/70">
        {{
          info.enabled
            ? $t("settings.remote_access_enabled")
            : $t("settings.remote_access_disabled")
        }}
      </div>
      <CardAction class="flex items-center gap-2 self-center">
        <Spinner v-if="switching" class="text-primary" />
        <Switch
          :model-value="info.enabled"
          :disabled="switching"
          :aria-label="$t('settings.remote_access_status')"
          class="relative before:absolute before:-inset-3 before:content-['']"
          @update:model-value="$emit('toggle', $event)"
        />
      </CardAction>
    </CardHeader>
    <CardContent v-if="info.enabled" class="flex flex-wrap gap-3">
      <Badge
        v-if="info.connected"
        class="max-w-full border-transparent bg-green-700 px-3 py-1 text-left text-sm whitespace-normal text-white [overflow-wrap:anywhere]"
      >
        {{ $t("settings.remote_access_connected") }}
      </Badge>
      <Badge
        v-else
        variant="warning"
        class="max-w-full px-3 py-1 text-left text-sm whitespace-normal [overflow-wrap:anywhere]"
      >
        {{ $t("settings.remote_access_connecting") }}
      </Badge>
      <Badge
        variant="outline"
        class="max-w-full px-3 py-1 text-left text-sm whitespace-normal [overflow-wrap:anywhere]"
        :class="
          info.using_ha_cloud
            ? 'border-green-600 text-green-700 dark:text-green-400'
            : ''
        "
      >
        {{
          info.using_ha_cloud
            ? $t("settings.remote_access_mode_optimized")
            : $t("settings.remote_access_mode_basic")
        }}
      </Badge>
    </CardContent>
  </Card>
</template>

<script setup lang="ts">
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import type { RemoteAccessInfo } from "@/plugins/api/interfaces";

defineProps<{ info: RemoteAccessInfo; switching: boolean }>();
defineEmits<{ toggle: [enabled: boolean] }>();
</script>
