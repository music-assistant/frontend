<template>
  <!-- Connected server info -->
  <div v-if="serverName" class="mb-4 text-center">
    <Badge
      class="h-6.5 max-w-full border-0 bg-green-500/15 px-2.5 font-normal text-green-700 dark:text-green-400"
    >
      <CircleCheck />
      <span class="truncate">{{ serverName }}</span>
    </Badge>
  </div>

  <div v-if="showPasswordForm" class="mb-6 flex flex-col gap-4">
    <LoginTextField
      ref="usernameField"
      v-model="username"
      :label="$t('login.username', 'Username')"
      :placeholder="$t('login.username_placeholder', 'Enter your username')"
      :disabled="authenticating"
      :autofocus="!store.isTouchscreen"
      autocomplete="username webauthn"
      autocapitalize="none"
      autocorrect="off"
      spellcheck="false"
    />

    <LoginTextField
      v-model="password"
      :label="$t('login.password', 'Password')"
      :placeholder="$t('login.password_placeholder', 'Enter your password')"
      :type="showPassword ? 'text' : 'password'"
      :error="passwordError"
      :disabled="authenticating"
      autocomplete="current-password"
      autocapitalize="none"
      autocorrect="off"
      spellcheck="false"
      @keyup.enter="emit('login')"
    >
      <template #end>
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            type="button"
            size="icon-sm"
            :disabled="authenticating"
            :aria-label="
              showPassword
                ? $t('settings.hide_password', 'Hide password')
                : $t('settings.show_password', 'Show password')
            "
            @mousedown.prevent
            @click="showPassword = !showPassword"
          >
            <EyeOff v-if="showPassword" class="size-5" />
            <Eye v-else class="size-5" />
          </InputGroupButton>
        </InputGroupAddon>
      </template>
    </LoginTextField>
  </div>

  <!-- Sign In Button -->
  <Button
    v-if="showPasswordForm"
    type="button"
    class="mb-6 flex h-13 w-full rounded-lg text-lg tracking-[0.0892857143em] max-[500px]:text-[0.9375rem]"
    :loading="authenticating && !startedProviderId"
    :disabled="!!startedProviderId || !username.trim() || !password.trim()"
    @click="emit('login')"
  >
    {{ $t("login.sign_in", "Sign In") }}
  </Button>

  <!-- Why a sign-in with one of the methods below failed -->
  <Alert
    v-if="loginError"
    variant="destructive"
    class="mb-4"
    data-testid="sign-in-error"
  >
    <TriangleAlert />
    <AlertDescription>{{ loginError }}</AlertDescription>
  </Alert>

  <!-- A sign-in that goes on outside the app -->
  <p
    v-if="openInBrowser"
    role="status"
    class="mb-4 text-center text-sm text-muted-foreground"
  >
    {{ $t("login.complete_in_browser", "Complete sign-in in your browser") }}
  </p>

  <!-- The other sign-in methods -->
  <div v-if="signInMethods.length" class="flex flex-col gap-4">
    <SignInMethodButton
      v-for="method in signInMethods"
      :key="method.provider_id"
      :method="method"
      :loading="startedProviderId === method.provider_id"
      :disabled="authenticating"
      @click="emit('signInWith', method.provider_id)"
    />
  </div>

  <!-- Back button -->
  <Button
    v-if="canGoBack"
    type="button"
    variant="ghost"
    class="mt-4 flex w-full tracking-[0.0892857143em] uppercase"
    :disabled="authenticating"
    @click="emit('back')"
  >
    {{ $t("login.different_server", "Use different server") }}
  </Button>
</template>

<script setup lang="ts">
import LoginTextField from "@/components/login/LoginTextField.vue";
import SignInMethodButton from "@/components/login/SignInMethodButton.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InputGroupAddon, InputGroupButton } from "@/components/ui/input-group";
import type { SignInMethod } from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import { CircleCheck, Eye, EyeOff, TriangleAlert } from "@lucide/vue";
import { useIntersectionObserver } from "@vueuse/core";
import { ref, useTemplateRef } from "vue";

const username = defineModel<string>("username", { required: true });
const password = defineModel<string>("password", { required: true });

defineProps<{
  /** The connected server, shown above the form; null leaves it out. */
  serverName: string | null;
  /** Offers to connect to another server. */
  canGoBack: boolean;
  /** Whether a sign-in runs, with the password or with a method. */
  authenticating: boolean;
  /** The method a sign-in was started with, null for the password. */
  startedProviderId: string | null;
  /** Whether a sign-in with a method is open in the system browser. */
  openInBrowser: boolean;
  /** Why the server refused the username and password. */
  passwordError: string | null;
  /** Why a sign-in with a method failed. */
  loginError: string | null;
  signInMethods: SignInMethod[];
  /** Offers to sign in with a username and password. */
  showPasswordForm: boolean;
}>();

const emit = defineEmits<{
  login: [];
  signInWith: [providerId: string];
  back: [];
}>();

const showPassword = ref(false);

// The form can be made while the page is still hidden, where nothing takes the
// focus, so the username gets it once the field comes into view. Not on a touch
// screen: iOS offers the saved logins and passkeys at the first field that takes
// the focus, and that is up to the user's tap.
const usernameField =
  useTemplateRef<InstanceType<typeof LoginTextField>>("usernameField");
const { stop } = useIntersectionObserver(
  () => usernameField.value?.$el as HTMLElement | undefined,
  ([entry]) => {
    if (!entry?.isIntersecting) return;
    if (!store.isTouchscreen) usernameField.value?.focus();
    stop();
  },
);
</script>
