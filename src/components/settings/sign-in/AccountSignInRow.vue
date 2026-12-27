<template>
  <Item
    class="flex-col flex-nowrap items-stretch gap-4 rounded-none border-0 p-3 @4xl:col-span-full @4xl:px-4"
    data-testid="account-sign-in"
  >
    <div class="flex min-w-0 items-start gap-3">
      <CatalogIconTile :src="logo" :size="36" />
      <div class="min-w-0 flex-1">
        <span class="text-[15px] leading-5 font-semibold">
          {{ $t("settings.sign_in_methods.account.title") }}
        </span>
        <p class="m-0 mt-0.5 text-[13px] leading-[18px] text-muted-foreground">
          {{ $t("settings.sign_in_methods.account.description") }}
        </p>
      </div>
    </div>

    <!-- about as high as the fields, which come in together -->
    <Skeleton v-if="loading" class="h-32 md:ml-12" />
    <FieldGroup v-else-if="policy || passkeyAddresses" class="gap-4 md:pl-12">
      <template v-if="policy">
        <Alert
          v-if="notInForce"
          variant="warning"
          data-testid="sign-in-policy-not-in-force"
        >
          <TriangleAlert aria-hidden="true" />
          <AlertDescription>
            {{ $t("settings.sign_in_methods.policy.not_in_force") }}
          </AlertDescription>
        </Alert>

        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel :for="`${formId}-password`">
              {{ $t("settings.sign_in_methods.policy.allow_password") }}
            </FieldLabel>
            <FieldDescription :id="`${formId}-password-description`">
              {{
                $t("settings.sign_in_methods.policy.allow_password_description")
              }}
            </FieldDescription>
            <FieldDescription
              v-if="needsLinkedAdmin"
              data-testid="sign-in-policy-link-admin-first"
            >
              {{ $t("settings.sign_in_methods.policy.link_admin_first") }}
              <RouterLink
                :to="{ name: 'profilesecurity' }"
                class="text-primary"
              >
                {{ $t("settings.sign_in_methods.policy.open_security") }}
              </RouterLink>
            </FieldDescription>
          </FieldContent>
          <Spinner v-if="saving" />
          <Switch
            :id="`${formId}-password`"
            :model-value="policy.password_login_enabled"
            :disabled="!canChange || needsLinkedAdmin"
            :aria-describedby="`${formId}-password-description`"
            data-testid="sign-in-policy-password-switch"
            @update:model-value="setPasswordLogin"
          />
        </Field>
      </template>

      <Field v-if="passkeyAddresses" data-testid="account-passkeys">
        <FieldTitle>
          {{ $t("settings.sign_in_methods.account.passkeys") }}
        </FieldTitle>
        <template v-if="passkeyAddresses.length">
          <FieldDescription>
            {{ $t("settings.sign_in_methods.account.passkeys_description") }}
          </FieldDescription>
          <ul class="m-0 list-none p-0">
            <li v-for="address in passkeyAddresses" :key="address">
              <code class="text-sm break-all" data-testid="passkey-address">{{
                address
              }}</code>
            </li>
          </ul>
        </template>
        <FieldDescription v-else data-testid="passkeys-not-set-up">
          {{ $t("settings.sign_in_methods.account.passkeys_not_set_up") }}
          <RouterLink
            :to="{ name: 'remoteaccesssettings' }"
            class="me-3 text-primary"
          >
            {{ $t("settings.sign_in_methods.account.open_remote_access") }}
          </RouterLink>
          <RouterLink :to="{ name: 'networksettings' }" class="text-primary">
            {{ $t("settings.sign_in_methods.account.open_network") }}
          </RouterLink>
        </FieldDescription>
      </Field>
    </FieldGroup>

    <AlertDialog v-model:open="confirmingTurnOff">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ $t("settings.sign_in_methods.policy.confirm_title") }}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {{ $t("settings.sign_in_methods.policy.confirm_message") }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ $t("cancel") }}</AlertDialogCancel>
          <AlertDialogAction
            :class="buttonVariants({ variant: 'destructive' })"
            data-testid="sign-in-policy-confirm-turn-off"
            @click="emit('save', { password_login_enabled: false })"
          >
            {{ $t("settings.sign_in_methods.policy.confirm") }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Item>
</template>

<script setup lang="ts">
import logo from "@/assets/icon.svg";
import CatalogIconTile from "@/components/settings/catalog/CatalogIconTile.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Item } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import type { AuthPolicyChanges } from "@/composables/settings/useSignInPolicy";
import { type AuthPolicy, Scope } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { $t } from "@/plugins/i18n";
import { TriangleAlert } from "@lucide/vue";
import { computed, ref, useId } from "vue";
import { RouterLink } from "vue-router";

/**
 * The built-in account in the list of sign-in methods: whether people may sign
 * in with its password, which saves at once, and where its passkeys work.
 */
const props = defineProps<{
  // null until it is loaded, and when this user can not read it
  policy: AuthPolicy | null;
  // the policy or the passkey addresses are not loaded yet
  loading: boolean;
  // a change of the policy is being saved
  saving: boolean;
  // null while they are not known
  passkeyAddresses: string[] | null;
}>();

const emit = defineEmits<{
  save: [changes: AuthPolicyChanges];
}>();

const formId = useId();
const confirmingTurnOff = ref(false);

const canChange = computed(
  () => authManager.hasScope(Scope.USERS_MANAGE) && !props.saving,
);
const needsLinkedAdmin = computed(
  () =>
    !!props.policy?.password_login_enabled &&
    !props.policy.can_disable_password_login,
);
const notInForce = computed(
  () =>
    props.policy?.password_login_enabled === false &&
    !props.policy.can_disable_password_login,
);

const setPasswordLogin = (enabled: boolean) => {
  if (enabled) {
    emit("save", { password_login_enabled: true });
  } else {
    confirmingTurnOff.value = true;
  }
};
</script>
