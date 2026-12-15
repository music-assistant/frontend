<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[440px]">
      <DialogHeader>
        <DialogTitle>
          {{ $t("providers.creative_tonie.draft.rename_title") }}
        </DialogTitle>
      </DialogHeader>
      <form id="form-rename-chapter" @submit.prevent="submit">
        <Input v-model="title" :maxlength="MAX_TITLE_LENGTH" autofocus />
      </form>
      <DialogFooter>
        <Button variant="outline" @click="open = false">
          {{ $t("cancel") }}
        </Button>
        <Button
          type="submit"
          form="form-rename-chapter"
          :disabled="!title.trim()"
        >
          {{ $t("providers.creative_tonie.draft.rename") }}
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
import { $t } from "@/plugins/i18n";
import { ref, watch } from "vue";

// the server cuts a title at this length, like the mytonies app
const MAX_TITLE_LENGTH = 100;

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  current: string;
}>();
const emit = defineEmits<{
  rename: [title: string];
}>();

const title = ref("");
watch(open, (isOpen) => {
  if (isOpen) title.value = props.current;
});

function submit(): void {
  const trimmed = title.value.trim();
  if (!trimmed) return;
  emit("rename", trimmed);
  open.value = false;
}
</script>
