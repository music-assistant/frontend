<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ $t("auth.passkeys.rename_title") }}</DialogTitle>
        <DialogDescription>
          {{ $t("auth.passkeys.rename_description") }}
        </DialogDescription>
      </DialogHeader>
      <form id="form-rename-passkey" @submit.prevent="rename">
        <Field>
          <FieldLabel for="passkey-name">
            {{ $t("auth.passkeys.name") }}
          </FieldLabel>
          <Input
            id="passkey-name"
            v-model="name"
            :maxlength="PASSKEY_NAME_MAX_LENGTH"
            autocomplete="off"
            autofocus
          />
        </Field>
      </form>
      <DialogFooter>
        <Button variant="outline" @click="open = false">
          {{ $t("cancel") }}
        </Button>
        <Button
          type="submit"
          form="form-rename-passkey"
          :disabled="!name.trim()"
          :loading="saving"
          data-testid="save-passkey-name"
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PASSKEY_NAME_MAX_LENGTH } from "@/helpers/passkeys";
import { api, ApiCommandError } from "@/plugins/api";
import type { PasskeyInfo } from "@/plugins/api/interfaces";
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

/** Asks for a new name for a passkey of the signed-in user and saves it. */

const props = defineProps<{
  /** The passkey to rename. */
  passkey: PasskeyInfo | null;
}>();

const emit = defineEmits<{ renamed: [] }>();

const open = defineModel<boolean>("open", { required: true });

const { t } = useI18n();

const name = ref("");
const saving = ref(false);

const rename = async () => {
  const newName = name.value.trim();
  if (!props.passkey || !newName || saving.value) return;

  saving.value = true;
  try {
    await api.renamePasskey(props.passkey.credential_id, newName);
    toast.success(t("auth.passkeys.renamed"));
    open.value = false;
    emit("renamed");
  } catch (error) {
    // the dialog stays open to try again
    toast.error(
      (error instanceof ApiCommandError && error.details) ||
        t("auth.passkeys.rename_failed"),
    );
  } finally {
    saving.value = false;
  }
};

watch(open, (isOpen) => {
  if (isOpen) name.value = props.passkey?.name ?? "";
});
</script>
