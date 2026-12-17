<template>
  <Alert v-if="!dismissed" variant="warning" :class="{ 'pe-10': dismissible }">
    <TriangleAlert />
    <AlertDescription
      class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
    >
      <span class="grow basis-48">{{ message }}</span>
      <Button
        v-if="actionLabel"
        variant="warning"
        size="sm"
        :loading="loading"
        @click="emit('action')"
      >
        {{ actionLabel }}
      </Button>
    </AlertDescription>
    <Button
      v-if="dismissible"
      variant="ghost"
      size="icon-sm"
      class="absolute top-1.5 right-1.5 md:top-1/2 md:-translate-y-1/2"
      :aria-label="$t('close')"
      @click="dismissed = true"
    >
      <X />
    </Button>
  </Alert>
</template>

<script setup lang="ts">
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { $t } from "@/plugins/i18n";
import { TriangleAlert, X } from "@lucide/vue";
import { ref } from "vue";

defineProps<{
  message: string;
  actionLabel?: string;
  loading?: boolean;
  dismissible?: boolean;
}>();

const emit = defineEmits<{
  action: [];
}>();

const dismissed = ref(false);
</script>
