<template>
  <Card>
    <CardHeader>
      <CardTitle>
        {{ hasPassword ? $t("auth.change_password") : $t("auth.set_password") }}
      </CardTitle>
      <CardDescription>
        {{
          hasPassword
            ? $t("auth.update_your_password")
            : $t("auth.set_password_description")
        }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <div
        v-if="store.isIngressSession"
        class="mb-4 rounded-lg border border-blue-500/20 bg-blue-500/10 p-4 text-sm text-blue-600 dark:text-blue-400"
      >
        {{ $t("auth.ingress_password_note") }}
      </div>

      <form id="form-password-settings" @submit.prevent="form.handleSubmit">
        <FieldGroup>
          <form.Field v-if="hasPassword" name="currentPassword">
            <template #default="{ field }">
              <FormTextField
                :field="field"
                :label="$t('auth.old_password')"
                type="password"
                autocomplete="current-password"
              />
            </template>
          </form.Field>

          <form.Field name="newPassword">
            <template #default="{ field }">
              <FormTextField
                :field="field"
                :label="$t('auth.new_password')"
                type="password"
                autocomplete="new-password"
              />
            </template>
          </form.Field>

          <form.Field name="confirmPassword">
            <template #default="{ field }">
              <FormTextField
                :field="field"
                :label="$t('auth.confirm_password')"
                type="password"
                autocomplete="new-password"
              />
            </template>
          </form.Field>
        </FieldGroup>
      </form>
    </CardContent>
    <CardFooter>
      <Button
        type="submit"
        form="form-password-settings"
        :disabled="!canChangePassword"
        :loading="changing"
      >
        {{ hasPassword ? $t("auth.update_password") : $t("auth.set_password") }}
      </Button>
    </CardFooter>
  </Card>
</template>

<script setup lang="ts">
import { useForm } from "@tanstack/vue-form";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

import FormTextField from "@/components/forms/FormTextField.vue";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { runAfterPreferenceWrites } from "@/composables/userPreferences";
import { userHasPassword } from "@/helpers/users";
import { createPasswordSchema } from "@/lib/forms/profile";
import { api, ApiCommandError } from "@/plugins/api";
import { store } from "@/plugins/store";

/**
 * A card to change the password of the signed-in user, or to set one for a user
 * who has none.
 */

const INVALID_DATA_ERROR_CODE = 3;

const { t } = useI18n();

const changing = ref(false);

const hasPassword = computed(() => userHasPassword(store.currentUser));

const form = useForm({
  defaultValues: {
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  },
  validators: {
    onSubmit: createPasswordSchema(t),
  },
  onSubmit: async ({ value }) => {
    if (!store.currentUser) return;

    const isChange = hasPassword.value;
    changing.value = true;

    try {
      await savePassword(
        store.currentUser.user_id,
        value.newPassword,
        isChange ? value.currentPassword : undefined,
      );
      toast.success(
        isChange ? t("auth.password_changed") : t("auth.password_set"),
      );
      form.reset();
    } catch (error) {
      const reason = error instanceof ApiCommandError && error.details;
      // the new password is already checked here, so what the server finds
      // invalid is the current one
      if (isChange && reason && error.error_code === INVALID_DATA_ERROR_CODE) {
        showCurrentPasswordError(reason);
      } else {
        toast.error(reason || t("auth.password_change_failed"));
      }
    } finally {
      changing.value = false;
    }
  },
});

const values = form.useStore((state) => state.values);

const canChangePassword = computed(() => {
  const { currentPassword, newPassword, confirmPassword } = values.value;
  return (
    newPassword === confirmPassword &&
    confirmPassword.length > 0 &&
    (!hasPassword.value || currentPassword.length > 0)
  );
});

async function savePassword(
  userId: string,
  newPassword: string,
  currentPassword?: string,
): Promise<void> {
  // the reply carries the preferences as well, so it takes its turn among the
  // writes of those, and only lands on the account that asked for it
  await runAfterPreferenceWrites(async () => {
    const saved = await api.changePassword(newPassword, currentPassword);
    if (store.currentUser?.user_id === userId) store.currentUser = saved;
  });
}

function showCurrentPasswordError(message: string): void {
  // cleared by the form as soon as the field is edited
  form.setFieldMeta("currentPassword", (meta) => ({
    ...meta,
    errorMap: { ...meta.errorMap, onSubmit: { message } },
  }));
}
</script>
