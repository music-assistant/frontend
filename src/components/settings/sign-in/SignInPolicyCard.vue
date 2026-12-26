<template>
  <Card v-if="policy" data-testid="sign-in-policy">
    <CardHeader>
      <CardTitle>{{ $t("settings.sign_in_methods.policy.title") }}</CardTitle>
      <CardDescription>
        {{ $t("settings.sign_in_methods.policy.description") }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <FieldGroup>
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

        <Field
          v-if="launchChoices.length"
          data-testid="sign-in-policy-auto-launch"
        >
          <FieldLabel :for="`${formId}-auto-launch`">
            {{ $t("settings.sign_in_methods.policy.auto_launch") }}
          </FieldLabel>
          <Select
            :model-value="policy.auto_launch_provider_id ?? NO_AUTO_LAUNCH"
            :disabled="!canChange"
            @update:model-value="setAutoLaunch"
          >
            <SelectTrigger :id="`${formId}-auto-launch`" class="w-full">
              <!-- by itself it keeps the name an option had when it was added -->
              <SelectValue>{{ launchLabel }}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem :value="NO_AUTO_LAUNCH">
                {{ $t("settings.sign_in_methods.policy.auto_launch_none") }}
              </SelectItem>
              <SelectItem
                v-for="choice in launchChoices"
                :key="choice.id"
                :value="choice.id"
              >
                {{ choice.name }}
              </SelectItem>
            </SelectContent>
          </Select>
          <FieldDescription>
            {{ $t("settings.sign_in_methods.policy.auto_launch_description") }}
          </FieldDescription>
          <div class="flex min-h-7 items-center gap-1">
            <code
              class="text-sm break-all"
              data-testid="sign-in-policy-login-page"
              >{{ loginPageUrl }}</code
            >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              class="size-7 shrink-0"
              :aria-label="
                $t('settings.sign_in_methods.policy.copy_login_page')
              "
              :title="$t('settings.sign_in_methods.policy.copy_login_page')"
              data-testid="sign-in-policy-copy-login-page"
              @click="copyLoginPageUrl"
            >
              <Copy class="size-4" />
            </Button>
          </div>
          <FieldDescription>
            {{ $t("settings.sign_in_methods.policy.login_page_description") }}
          </FieldDescription>
        </Field>
      </FieldGroup>
    </CardContent>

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
            @click="savePolicy({ password_login_enabled: false })"
          >
            {{ $t("settings.sign_in_methods.policy.confirm") }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Card>
  <Skeleton v-else-if="loading" class="h-40 rounded-xl" />
</template>

<script setup lang="ts">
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
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { useSignInPolicy } from "@/composables/settings/useSignInPolicy";
import { isHomeAssistantIngressSession } from "@/helpers/ingress";
import { remoteAccessLink } from "@/helpers/remote_access";
import { copyToClipboard } from "@/helpers/utils";
import { api } from "@/plugins/api";
import { Scope } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { $t } from "@/plugins/i18n";
import { remoteConnectionManager } from "@/plugins/remote/connection-manager";
import { Copy, TriangleAlert } from "@lucide/vue";
import type { AcceptableValue } from "reka-ui";
import { computed, ref, useId } from "vue";
import { RouterLink } from "vue-router";
import { toast } from "vue-sonner";

/**
 * The sign-in policy of the server: whether people may use a password, and the
 * sign-in method the login page opens by itself. Every change saves at once.
 */

// a select item can not have an empty value
const NO_AUTO_LAUNCH = "none";
// keeps the login page from opening a sign-in method by itself
const FULL_LOGIN_PARAM = "local";

const { policy, loading, saving, browserMethods, savePolicy } =
  useSignInPolicy();

const formId = useId();
const confirmingTurnOff = ref(false);
const loginPageUrl = computed(() => {
  const url = new URL(getLoginPageAddress());
  url.searchParams.set(FULL_LOGIN_PARAM, "1");
  return url.toString();
});

const canChange = computed(
  () => authManager.hasScope(Scope.USERS_MANAGE) && !saving.value,
);
const needsLinkedAdmin = computed(
  () =>
    !!policy.value?.password_login_enabled &&
    !policy.value.can_disable_password_login,
);
const notInForce = computed(
  () =>
    policy.value?.password_login_enabled === false &&
    !policy.value.can_disable_password_login,
);
const launchChoices = computed(() => {
  const choices = browserMethods.value.map(({ provider_id, name }) => ({
    id: provider_id,
    name,
  }));
  const chosenId = policy.value?.auto_launch_provider_id;
  // the server keeps the choice while its provider is not loaded
  if (chosenId && !choices.some(({ id }) => id === chosenId)) {
    choices.push({
      id: chosenId,
      name: $t("settings.sign_in_methods.policy.auto_launch_unavailable"),
    });
  }
  return choices;
});
const launchLabel = computed(
  () =>
    launchChoices.value.find(
      ({ id }) => id === policy.value?.auto_launch_provider_id,
    )?.name ?? $t("settings.sign_in_methods.policy.auto_launch_none"),
);

const setPasswordLogin = (enabled: boolean) => {
  if (enabled) {
    void savePolicy({ password_login_enabled: true });
  } else {
    confirmingTurnOff.value = true;
  }
};

const setAutoLaunch = (value: AcceptableValue) => {
  void savePolicy({
    auto_launch_provider_id: value === NO_AUTO_LAUNCH ? null : String(value),
  });
};

const copyLoginPageUrl = async () => {
  if (await copyToClipboard(loginPageUrl.value)) {
    toast.success($t("settings.server_url.copied"));
  } else {
    toast.error($t("settings.server_url.copy_failed"));
  }
};

/**
 * Return where a browser finds the login page of this server: the page the app
 * is on, unless the remote app or Home Assistant shows it.
 */
function getLoginPageAddress(): string {
  const remoteId = remoteConnectionManager.currentRemoteId.value;
  if (remoteId) return remoteAccessLink(remoteId);
  // Home Assistant signs its own user in, so its address has no login page
  const serverAddress = isHomeAssistantIngressSession(api.serverInfo.value)
    ? api.serverInfo.value?.internal_url
    : null;
  return serverAddress || window.location.origin + window.location.pathname;
}
</script>
