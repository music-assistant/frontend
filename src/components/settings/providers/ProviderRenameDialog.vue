<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[400px]" :aria-describedby="undefined">
      <DialogHeader>
        <DialogTitle>{{ $t("settings.provider_name") }}</DialogTitle>
      </DialogHeader>
      <form @submit.prevent="emit('save', editName)">
        <Input
          v-model="editName"
          :aria-label="$t('settings.provider_name')"
          :placeholder="
            api.getProvider(config.instance_id)?.name ||
            api.providerManifests[config.domain]?.name
          "
        />
      </form>
      <DialogFooter>
        <Button variant="outline" @click="open = false">
          {{ $t("close") }}
        </Button>
        <Button
          data-testid="provider-rename-save"
          :loading="loading"
          @click="emit('save', editName)"
        >
          {{ $t("settings.save") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/plugins/api";
import type { ProviderConfig } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { ref, watch } from "vue";

/**
 * Asks for the custom name of a provider. It stays open after a save, for the caller
 * to close once the name is stored.
 */
const props = defineProps<{
  config: ProviderConfig;
  /** Whether the name is being saved. */
  loading: boolean;
}>();

const emit = defineEmits<{
  save: [name: string];
}>();

const open = defineModel<boolean>("open", { required: true });

const editName = ref("");

watch(open, (isOpen) => {
  if (isOpen) editName.value = props.config.name || "";
});
</script>
