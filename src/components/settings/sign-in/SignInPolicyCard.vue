<template>
  <Card v-if="policy && launchChoices.length" data-testid="sign-in-policy">
    <CardHeader>
      <CardTitle>{{ $t("settings.sign_in_methods.policy.title") }}</CardTitle>
      <CardDescription>
        {{ $t("settings.sign_in_methods.policy.description") }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <Field data-testid="sign-in-policy-auto-launch">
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
            :aria-label="$t('settings.sign_in_methods.policy.copy_login_page')"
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
    </CardContent>
  </Card>
  <Skeleton v-else-if="loading && hasSignInProvider" class="h-40 rounded-xl" />
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { AuthPolicyChanges } from "@/composables/settings/useSignInPolicy";
import { isHomeAssistantIngressSession } from "@/helpers/ingress";
import { FULL_LOGIN_PARAM } from "@/helpers/login_page";
import { remoteAccessLink } from "@/helpers/remote_access";
import { copyToClipboard } from "@/helpers/utils";
import { api } from "@/plugins/api";
import {
  type AuthPolicy,
  ProviderType,
  Scope,
  type SignInMethod,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { $t } from "@/plugins/i18n";
import { remoteConnectionManager } from "@/plugins/remote/connection-manager";
import { Copy } from "@lucide/vue";
import type { AcceptableValue } from "reka-ui";
import { computed, useId } from "vue";
import { toast } from "vue-sonner";

/**
 * What the login page does: the sign-in method it opens by itself, which only
 * matters while there is one that can. Every change saves at once.
 */
const props = defineProps<{
  // null until it is loaded, and when this user can not read it
  policy: AuthPolicy | null;
  loading: boolean;
  // a change is being saved
  saving: boolean;
  // the methods the login page can open by itself
  browserMethods: SignInMethod[];
}>();

const emit = defineEmits<{
  save: [changes: AuthPolicyChanges];
}>();

// a select item can not have an empty value
const NO_AUTO_LAUNCH = "none";

const formId = useId();
const loginPageUrl = computed(() => {
  const url = new URL(getLoginPageAddress());
  url.searchParams.set(FULL_LOGIN_PARAM, "1");
  return url.toString();
});

const canChange = computed(
  () => authManager.hasScope(Scope.USERS_MANAGE) && !props.saving,
);
// without one the login page has nothing to open, so no card will come
const hasSignInProvider = computed(() =>
  Object.values(api.providers).some(({ type }) => type === ProviderType.AUTH),
);
const launchChoices = computed(() => {
  const choices = props.browserMethods.map(({ provider_id, name }) => ({
    id: provider_id,
    name,
  }));
  const chosenId = props.policy?.auto_launch_provider_id;
  // the server keeps the choice while its method can not be used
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
      ({ id }) => id === props.policy?.auto_launch_provider_id,
    )?.name ?? $t("settings.sign_in_methods.policy.auto_launch_none"),
);

const setAutoLaunch = (value: AcceptableValue) => {
  emit("save", {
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
