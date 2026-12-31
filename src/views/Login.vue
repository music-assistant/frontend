<template>
  <LoginShell :visible="showLoginUI">
    <LoginProgress
      v-if="
        step === 'auto-connect' ||
        step === 'connecting' ||
        step === 'auto-launch' ||
        step === 'reconnecting'
      "
      :step="step"
      :status-message="connectionStatusMessage"
      @cancel="step === 'auto-launch' ? stopAutoLaunch() : cancelConnection()"
    />

    <LoginServerSelect
      v-else-if="step === 'select-mode'"
      v-model:server-address="serverAddress"
      v-model:remote-id-parts="remoteIdParts"
      :remote-only="isRemoteOnlyMode"
      :show-server-address="showServerAddressInput"
      :remote-id-complete="remoteIdComplete"
      :connecting="isConnecting"
      :connection-error="connectionError"
      @connect="isRemoteOnlyMode ? connectToRemote() : connectToLocal()"
      @scan-qr="openQrScanner"
    />

    <LoginNewServer
      v-else-if="step === 'new-server'"
      :server-name="api.serverInfo.value?.name ?? null"
      :remote-id="remoteConnectionManager.currentRemoteId.value ?? ''"
      @continue="continueToLogin"
      @back="goBack"
    />

    <!-- After connection. Another server is only on offer for remote
         connections or when not hosted with API -->
    <LoginSignIn
      v-else-if="step === 'login'"
      v-model:username="username"
      v-model:password="password"
      :server-name="canChangeServer ? connectedServerName : null"
      :can-go-back="canChangeServer"
      :authenticating="isAuthenticating"
      :started-provider-id="startedProviderId"
      :open-in-browser="isOpenInBrowser"
      :password-error="passwordError"
      :login-error="loginError"
      :sign-in-methods="signInMethods"
      :show-password-form="showPasswordForm"
      @login="login"
      @sign-in-with="signInWith"
      @back="goBack"
    />

    <LoginError
      v-else-if="step === 'error'"
      :title="connectionErrorTitle"
      :message="connectionError"
      :detail="connectionErrorDetail"
      :reasons="connectionErrorReasons"
      @retry="retry"
    />

    <LoginGuestEnded
      v-else-if="step === 'guest-ended'"
      :kind="guestSessionEndedKind"
      @scan-qr="openQrScanner"
      @dismiss="dismissGuestSessionEnded"
    />

    <LoginQrScanner
      :open="showQrScanner"
      :for-guest="step === 'guest-ended'"
      :error="qrScannerError"
      @close="closeQrScanner"
      @detect="onQrCodeDetected"
      @error="onQrScannerError"
    />
  </LoginShell>
</template>

<script setup lang="ts">
import LoginError from "@/components/login/LoginError.vue";
import LoginGuestEnded from "@/components/login/LoginGuestEnded.vue";
import LoginNewServer from "@/components/login/LoginNewServer.vue";
import LoginProgress from "@/components/login/LoginProgress.vue";
import LoginQrScanner from "@/components/login/LoginQrScanner.vue";
import LoginServerSelect from "@/components/login/LoginServerSelect.vue";
import LoginShell from "@/components/login/LoginShell.vue";
import LoginSignIn from "@/components/login/LoginSignIn.vue";
import type { LoginEmit } from "@/composables/login/useConnectState";
import { useQrScanner } from "@/composables/login/useQrScanner";
import { useConnectFlow } from "@/composables/useConnectFlow";
import { api } from "@/plugins/api";
import { remoteConnectionManager } from "@/plugins/remote";
import { computed, onMounted, ref } from "vue";

// Props and emits
const emit = defineEmits<LoginEmit>();

const showLoginUI = ref(false);

// Registered before the mount hook of the connect flow, so the delay starts first.
onMounted(() => {
  // Delay showing login UI to prevent flash during auto-authentication
  setTimeout(() => {
    showLoginUI.value = true;
  }, 300);
});

const {
  step,
  isRemoteOnlyMode,
  isHostedWithAPI,
  showServerAddressInput,
  serverAddress,
  remoteIdParts,
  remoteIdComplete,
  isConnecting,
  connectionError,
  connectionErrorTitle,
  connectionErrorDetail,
  connectionErrorReasons,
  connectionStatusMessage,
  isRemoteConnection,
  connectedServerName,
  username,
  password,
  isAuthenticating,
  passwordError,
  loginError,
  signInMethods,
  showPasswordForm,
  startedProviderId,
  isOpenInBrowser,
  guestSessionEndedKind,
  dismissGuestSessionEnded,
  setRemoteIdFromString,
  connectToLocal,
  connectToRemote,
  login,
  signInWith,
  continueToLogin,
  stopAutoLaunch,
  goBack,
  cancelConnection,
  retry,
  handleAuthenticationError,
  handleConnectionError,
} = useConnectFlow(emit);

const {
  showQrScanner,
  qrScannerError,
  openQrScanner,
  closeQrScanner,
  onQrCodeDetected,
  onQrScannerError,
} = useQrScanner({ setRemoteIdFromString, connectToRemote });

const canChangeServer = computed(
  () => isRemoteConnection.value || !isHostedWithAPI.value,
);

// Expose the methods so App.vue can call them
defineExpose({
  handleAuthenticationError,
  handleConnectionError,
});
</script>
