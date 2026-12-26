<template>
  <v-app>
    <v-main v-show="showLoginUI" class="login-background">
      <v-container class="fill-height login-container" fluid>
        <v-row align="center" justify="center">
          <v-col cols="12" sm="10" class="md:max-w-lg">
            <v-card class="login-card" elevation="12" rounded="xl">
              <!-- Logo -->
              <div class="text-center login-header">
                <img
                  src="@/assets/icon.svg"
                  alt="Music Assistant"
                  class="login-logo"
                />
                <h1 class="login-title font-weight-bold">Music Assistant</h1>
                <p class="login-subtitle text-medium-emphasis">
                  Your Music, Your Way
                </p>
              </div>

              <!-- Auto-connecting State -->
              <template v-if="step === 'auto-connect'">
                <div class="text-center py-6">
                  <v-progress-circular
                    indeterminate
                    color="primary"
                    size="64"
                    class="mb-4"
                  />
                  <p class="text-body-2 text-medium-emphasis">
                    {{ connectionStatusMessage }}
                  </p>
                </div>
              </template>

              <!-- Connection Mode Selector -->
              <template v-if="step === 'select-mode'">
                <!-- Remote-only mode -->
                <div v-if="isRemoteOnlyMode" class="mb-4 text-center">
                  <v-icon color="primary" size="48" class="mb-2"
                    >mdi-cloud</v-icon
                  >
                  <p class="text-body-2 text-medium-emphasis mb-4">
                    {{
                      $t(
                        "login.remote_only_info",
                        "Connect to your Music Assistant server remotely",
                      )
                    }}
                  </p>
                </div>

                <!-- Local Server Input (only for development with vite dev server) -->
                <div v-if="showServerAddressInput" class="mb-4">
                  <label class="text-body-2 font-weight-medium mb-2 d-block">
                    {{ $t("login.server_address", "Server Address") }}
                  </label>
                  <v-text-field
                    v-model="serverAddress"
                    :placeholder="
                      $t(
                        'login.server_address_placeholder',
                        'http://192.168.1.100:8095',
                      )
                    "
                    variant="outlined"
                    density="comfortable"
                    hide-details="auto"
                    :error-messages="connectionError"
                    :disabled="isConnecting"
                    autocapitalize="none"
                    autocorrect="off"
                    spellcheck="false"
                    @keyup.enter="connectToLocal"
                  />
                  <p class="text-caption text-medium-emphasis mt-2">
                    {{
                      $t(
                        "login.server_address_hint",
                        "Enter the full URL of your Music Assistant server",
                      )
                    }}
                  </p>
                </div>

                <!-- Remote ID Input (for remote-only mode) -->
                <div v-if="isRemoteOnlyMode" class="mb-4">
                  <div class="d-flex align-center justify-space-between mb-2">
                    <label class="text-body-2 font-weight-medium">
                      {{ $t("login.remote_id", "Remote ID") }}
                    </label>
                    <v-btn
                      variant="text"
                      size="small"
                      color="primary"
                      class="text-none"
                      :disabled="isConnecting"
                      @click="openQrScanner"
                    >
                      <v-icon start size="small">mdi-qrcode-scan</v-icon>
                      {{ $t("login.scan_qr", "Scan QR") }}
                    </v-btn>
                  </div>
                  <SegmentedCodeInput
                    v-model="remoteIdParts"
                    :layout="remoteIdLayout"
                    :disabled="isConnecting"
                    :aria-label="$t('login.remote_id', 'Remote ID')"
                    @submit="connectToRemote"
                  />
                  <p
                    v-if="connectionError"
                    class="text-caption text-error mt-2"
                  >
                    {{ connectionError }}
                  </p>
                  <p class="text-caption text-medium-emphasis mt-2">
                    {{
                      $t(
                        "login.remote_id_hint",
                        'Find this in your server settings under "Remote Access"',
                      )
                    }}
                  </p>
                </div>

                <!-- Connect Button -->
                <v-btn
                  color="primary"
                  size="x-large"
                  block
                  rounded="lg"
                  class="mb-4 text-none"
                  :loading="isConnecting"
                  :disabled="
                    (isRemoteOnlyMode && !remoteIdComplete) ||
                    (showServerAddressInput && !serverAddress.trim())
                  "
                  @click="
                    isRemoteOnlyMode ? connectToRemote() : connectToLocal()
                  "
                >
                  {{ $t("login.connect", "Connect") }}
                </v-btn>
              </template>

              <!-- Login Form (after connection) -->
              <template v-if="step === 'login'">
                <!-- Connected server info (only show for remote connections) -->
                <div
                  v-if="
                    connectedServerName &&
                    (isRemoteConnection || !isHostedWithAPI)
                  "
                  class="text-center mb-4"
                >
                  <v-chip color="success" variant="tonal" size="small">
                    <v-icon start size="small">mdi-check-circle</v-icon>
                    {{ connectedServerName }}
                  </v-chip>
                </div>

                <!-- Username Field -->
                <div class="mb-4">
                  <label class="text-body-2 font-weight-medium mb-2 d-block">
                    {{ $t("login.username", "Username") }}
                  </label>
                  <v-text-field
                    v-model="username"
                    :placeholder="
                      $t('login.username_placeholder', 'Enter your username')
                    "
                    variant="outlined"
                    density="comfortable"
                    hide-details="auto"
                    :disabled="isAuthenticating"
                    autofocus
                    autocomplete="username"
                    autocapitalize="none"
                    autocorrect="off"
                    spellcheck="false"
                  />
                </div>

                <!-- Password Field -->
                <div class="mb-6">
                  <label class="text-body-2 font-weight-medium mb-2 d-block">
                    {{ $t("login.password", "Password") }}
                  </label>
                  <v-text-field
                    v-model="password"
                    :placeholder="
                      $t('login.password_placeholder', 'Enter your password')
                    "
                    :type="showPassword ? 'text' : 'password'"
                    variant="outlined"
                    density="comfortable"
                    hide-details="auto"
                    :append-inner-icon="
                      showPassword ? 'mdi-eye-off' : 'mdi-eye'
                    "
                    :error-messages="passwordError"
                    :disabled="isAuthenticating"
                    autocomplete="current-password"
                    autocapitalize="none"
                    autocorrect="off"
                    spellcheck="false"
                    @click:append-inner="showPassword = !showPassword"
                    @keyup.enter="login"
                  />
                </div>

                <!-- Sign In Button -->
                <v-btn
                  color="primary"
                  size="x-large"
                  block
                  rounded="lg"
                  class="mb-6 text-none"
                  :loading="isAuthenticating && !startedProviderId"
                  :disabled="
                    !!startedProviderId || !username.trim() || !password.trim()
                  "
                  @click="login"
                >
                  {{ $t("login.sign_in", "Sign In") }}
                </v-btn>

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

                <!-- External sign-in methods -->
                <div v-if="signInMethods.length" class="flex flex-col gap-4">
                  <SignInMethodButton
                    v-for="method in signInMethods"
                    :key="method.provider_id"
                    :method="method"
                    :loading="startedProviderId === method.provider_id"
                    :disabled="isAuthenticating"
                    @click="signInWith(method.provider_id)"
                  />
                </div>

                <!-- Back button (only show for remote connections or when not hosted with API) -->
                <v-btn
                  v-if="isRemoteConnection || !isHostedWithAPI"
                  variant="text"
                  class="mt-4"
                  block
                  :disabled="isAuthenticating"
                  @click="goBack"
                >
                  {{ $t("login.different_server", "Use different server") }}
                </v-btn>
              </template>

              <!-- Connecting State -->
              <template v-if="step === 'connecting'">
                <div class="text-center py-6">
                  <v-progress-circular
                    indeterminate
                    color="primary"
                    size="64"
                    class="mb-4"
                  />
                  <p class="text-h6 mb-2">
                    {{ $t("login.connecting", "Connecting...") }}
                  </p>
                  <p class="text-body-2 text-medium-emphasis">
                    {{ connectionStatusMessage }}
                  </p>
                </div>
                <v-btn variant="text" block @click="cancelConnection">
                  {{ $t("login.cancel", "Cancel") }}
                </v-btn>
              </template>

              <!-- Error State -->
              <template v-if="step === 'error'">
                <div class="text-center py-6">
                  <v-icon color="error" size="64" class="mb-4"
                    >mdi-alert-circle</v-icon
                  >
                  <p class="text-h6 mb-2">
                    {{
                      connectionErrorTitle ??
                      $t("login.connection_failed", "Connection Failed")
                    }}
                  </p>
                  <p
                    v-if="connectionError"
                    class="text-medium-emphasis"
                    :class="
                      connectionErrorReasons.length ? 'text-lg' : 'text-body-2'
                    "
                  >
                    {{ connectionError }}
                  </p>
                  <ul
                    v-if="connectionErrorReasons.length"
                    class="mt-4 list-none space-y-1 p-0 text-lg break-words"
                  >
                    <li v-for="reason in connectionErrorReasons" :key="reason">
                      {{ reason }}
                    </li>
                  </ul>
                  <p
                    v-if="connectionErrorDetail"
                    class="text-caption text-medium-emphasis mt-2"
                  >
                    {{ connectionErrorDetail }}
                  </p>
                </div>
                <v-btn color="primary" block rounded="lg" @click="retry">
                  {{ $t("login.try_again", "Try Again") }}
                </v-btn>
              </template>

              <!-- Ended Guest Session -->
              <template v-if="step === 'guest-ended'">
                <div class="text-center py-6">
                  <v-icon color="warning" size="64" class="mb-4"
                    >mdi-account-clock</v-icon
                  >
                  <p class="text-h6 mb-2">{{ guestSessionEndedTitle }}</p>
                  <p class="text-body-2 text-medium-emphasis">
                    {{ guestSessionEndedMessage }}
                  </p>
                </div>
                <v-btn
                  v-if="guestSessionEndedKind !== 'dashboard'"
                  color="primary"
                  block
                  rounded="lg"
                  prepend-icon="mdi-qrcode-scan"
                  @click="openQrScanner"
                >
                  {{ $t("login.scan_qr_code", "Scan QR Code") }}
                </v-btn>
                <v-btn
                  variant="text"
                  block
                  class="mt-2"
                  @click="dismissGuestSessionEnded"
                >
                  {{
                    $t("login.continue_to_app", "Continue to Music Assistant")
                  }}
                </v-btn>
              </template>

              <!-- Reconnecting State -->
              <template v-if="step === 'reconnecting'">
                <div class="text-center py-6">
                  <v-progress-circular
                    indeterminate
                    color="warning"
                    size="64"
                    class="mb-4"
                  />
                  <p class="text-h6 mb-2">
                    {{ $t("login.reconnecting", "Reconnecting") }}
                  </p>
                  <p class="text-body-2 text-medium-emphasis">
                    {{
                      $t(
                        "login.reconnecting_message",
                        "Attempting to reconnect to the server...",
                      )
                    }}
                  </p>
                </div>
              </template>
            </v-card>

            <!-- QR Scanner Dialog -->
            <v-dialog v-model="showQrScanner" max-width="400" persistent>
              <v-card class="qr-scanner-card" rounded="xl">
                <v-card-title class="d-flex align-center justify-space-between">
                  <span>{{ $t("login.scan_qr_code", "Scan QR Code") }}</span>
                  <v-btn
                    icon="mdi-close"
                    variant="text"
                    size="small"
                    @click="closeQrScanner"
                  />
                </v-card-title>
                <v-card-text class="qr-scanner-content">
                  <p class="text-body-2 text-medium-emphasis mb-4">
                    {{ scanQrHint }}
                  </p>
                  <div class="qr-scanner-wrapper">
                    <QrcodeStream
                      :paused="!showQrScanner"
                      @detect="onQrCodeDetected"
                      @error="onQrScannerError"
                    />
                  </div>
                  <v-alert
                    v-if="qrScannerError"
                    type="error"
                    variant="tonal"
                    density="compact"
                    class="mt-4"
                  >
                    {{ qrScannerError }}
                  </v-alert>
                </v-card-text>
              </v-card>
            </v-dialog>

            <!-- Footer -->
            <div class="text-center login-footer">
              <a
                href="https://www.openhomefoundation.org/"
                target="_blank"
                rel="noopener noreferrer"
                class="ohf-footer-link"
              >
                <p
                  class="text-caption text-medium-emphasis d-flex align-center justify-center"
                >
                  <span class="ohf-icon" aria-hidden="true"></span>
                  <span class="ohf-text"
                    >Music Assistant is a product from the Open Home
                    Foundation</span
                  >
                </p>
              </a>
            </div>
          </v-col>
        </v-row>
      </v-container>
    </v-main>
  </v-app>
</template>

<script setup lang="ts">
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { LoginEmit } from "@/composables/login/useConnectState";
import { useConnectFlow } from "@/composables/useConnectFlow";
import SignInMethodButton from "@/components/login/SignInMethodButton.vue";
import SegmentedCodeInput from "@/components/SegmentedCodeInput.vue";
import { REMOTE_ID_GROUPS } from "@/helpers/segmented_code";
import { computed, nextTick, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { QrcodeStream } from "vue-qrcode-reader";
import { TriangleAlert } from "@lucide/vue";

const { t } = useI18n();

// Props and emits
const emit = defineEmits<LoginEmit>();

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
  startedProviderId,
  guestSessionEndedKind,
  dismissGuestSessionEnded,
  setRemoteIdFromString,
  connectToLocal,
  connectToRemote,
  login,
  signInWith,
  goBack,
  cancelConnection,
  retry,
  handleAuthenticationError,
  handleConnectionError,
} = useConnectFlow(emit);

const showLoginUI = ref(false);
const remoteIdLayout = REMOTE_ID_GROUPS.map((length) => ({ length }));

// QR Scanner state
const showQrScanner = ref(false);
const qrScannerError = ref<string | null>(null);

const showPassword = ref(false);

// Computed
const getSubtitle = computed(() => {
  if (step.value === "auto-connect") {
    return t("login.auto_connecting", "Looking for your server...");
  }
  if (step.value === "login") {
    return t("login.sign_in_to_continue", "Sign in to continue");
  }
  if (step.value === "connecting") {
    return t("login.establishing_connection", "Establishing connection...");
  }
  return t("login.subtitle", "Connect to your music server");
});

const guestSessionEndedTitle = computed(() => {
  if (guestSessionEndedKind.value === "music_quiz") {
    return t("login.guest_ended_quiz_title", "Your quiz session has ended");
  }
  if (guestSessionEndedKind.value === "dashboard") {
    return t(
      "login.guest_ended_dashboard_title",
      "This dashboard session has ended",
    );
  }
  return t("login.guest_ended_party_title", "Your party session has ended");
});

// A rejoining guest needs the host's join QR, not the server settings one.
const scanQrHint = computed(() =>
  step.value === "guest-ended"
    ? t(
        "login.scan_qr_hint_guest",
        "Point your camera at the QR code the host is showing.",
      )
    : t(
        "login.scan_qr_hint",
        "Point your camera at the QR code shown in your Music Assistant server settings.",
      ),
);

const guestSessionEndedMessage = computed(() => {
  if (guestSessionEndedKind.value === "music_quiz") {
    return t(
      "login.guest_ended_quiz_message",
      "Ask the host to share the quiz link or QR code again to rejoin.",
    );
  }
  if (guestSessionEndedKind.value === "dashboard") {
    return t(
      "login.guest_ended_dashboard_message",
      "Cast the dashboard again from Music Assistant to continue.",
    );
  }
  return t(
    "login.guest_ended_party_message",
    "Ask the host to share the party link or QR code again to rejoin.",
  );
});

// Expose the methods so App.vue can call them
defineExpose({
  handleAuthenticationError,
  handleConnectionError,
});

// QR Scanner functions
const openQrScanner = () => {
  qrScannerError.value = null;
  showQrScanner.value = true;
};

const closeQrScanner = () => {
  showQrScanner.value = false;
  qrScannerError.value = null;
};

const onQrCodeDetected = (detectedCodes: { rawValue: string }[]) => {
  if (detectedCodes.length === 0) return;

  const qrData = detectedCodes[0].rawValue;

  // Try to extract remote_id and/or guest code from the QR code
  let extractedRemoteId: string | null = null;
  let extractedGuestCode: string | null = null;

  // Check if it's a URL with parameters
  try {
    const url = new URL(qrData);
    extractedRemoteId = url.searchParams.get("remote_id");
    extractedGuestCode = url.searchParams.get("join");
  } catch {
    // Not a URL, check if it's a raw remote ID (26 alphanumeric characters)
    const cleanData = qrData.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (cleanData.length === 26) {
      extractedRemoteId = cleanData;
    }
  }

  // If we have a guest code (party QR), navigate to the full URL
  // This will trigger the autoConnect flow with the code parameter
  if (extractedGuestCode) {
    closeQrScanner();

    // Build the URL and navigate to trigger guest login flow
    if (extractedRemoteId) {
      // Remote party
      const newUrl = `${window.location.origin}${window.location.pathname}?remote_id=${extractedRemoteId}&join=${extractedGuestCode}#/guest`;
      window.location.href = newUrl;
    } else {
      // Local party
      const newUrl = `${window.location.origin}${window.location.pathname}?join=${extractedGuestCode}#/guest`;
      window.location.href = newUrl;
    }
    return;
  }

  // If we only have a remote ID (regular remote access QR), connect to remote
  if (extractedRemoteId) {
    setRemoteIdFromString(extractedRemoteId);
    closeQrScanner();
    nextTick(() => {
      connectToRemote();
    });
  } else {
    qrScannerError.value = t(
      "login.qr_invalid",
      "Invalid QR code. Please scan a Music Assistant QR code.",
    );
  }
};

const onQrScannerError = (error: Error) => {
  console.error("[Login] QR scanner error:", error);
  qrScannerError.value = t(
    "login.qr_camera_error",
    "Could not access camera. Please check permissions.",
  );
};

onMounted(() => {
  // Delay showing login UI to prevent flash during auto-authentication
  setTimeout(() => {
    showLoginUI.value = true;
  }, 300);
});
</script>

<style scoped>
/* CSS Variables matching Music Assistant server styling */
.login-background {
  --fg: #000000;
  --background: #f5f5f5;
  --panel: #ffffff;
  --primary: #03a9f4;
  --text-secondary: rgba(0, 0, 0, 0.6);
  --text-tertiary: rgba(0, 0, 0, 0.4);
  --border: rgba(0, 0, 0, 0.1);
  --input-bg: rgba(0, 0, 0, 0.03);
  --input-focus-bg: rgba(3, 169, 244, 0.05);
  --error-text: #d32f2f;
  --success: #4caf50;

  background: var(--background);
  box-sizing: border-box;
  min-height: 100vh;
  color: var(--fg);
  opacity: 0;
  animation: fadeIn 0.3s ease-in forwards;
  height: 100vh;
  overflow-y: auto;
  overflow-x: hidden;
  padding: var(--device-inset-top) var(--device-inset-right)
    var(--device-inset-bottom) var(--device-inset-left);
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.login-container {
  padding: 12px;
}

@media (max-width: 500px) {
  .login-container {
    padding: 8px;
  }
}

/* Dark mode */
@media (prefers-color-scheme: dark) {
  .login-background {
    --fg: #ffffff;
    --background: #181818;
    --panel: #232323;
    --text-secondary: rgba(255, 255, 255, 0.7);
    --text-tertiary: rgba(255, 255, 255, 0.4);
    --border: rgba(255, 255, 255, 0.08);
    --input-bg: rgba(255, 255, 255, 0.05);
    --input-focus-bg: rgba(3, 169, 244, 0.08);
    --error-text: #ff6b6b;
    --success: #66bb6a;
  }
}

.login-card {
  background: var(--panel) !important;
  border: 1px solid var(--border);
  padding: 2rem;
}

/* Mobile responsive padding */
@media (max-width: 500px) {
  .login-card {
    padding: 1.25rem;
  }
}

.login-header {
  margin-bottom: 1.5rem;
}

@media (max-width: 500px) {
  .login-header {
    margin-bottom: 1rem;
  }
}

.login-logo {
  width: 80px;
  height: 80px;
  margin-bottom: 1rem;
}

/* Smaller logo on mobile */
@media (max-width: 500px) {
  .login-logo {
    width: 60px;
    height: 60px;
    margin-bottom: 0.75rem;
  }
}

.login-title {
  font-size: 1.5rem;
}

@media (max-width: 500px) {
  .login-title {
    font-size: 1.25rem;
  }
}

.login-subtitle {
  font-size: 0.875rem;
  margin-top: 0.5rem;
}

@media (max-width: 500px) {
  .login-subtitle {
    font-size: 0.8125rem;
    margin-top: 0.25rem;
  }
}

:deep(.v-field) {
  border-radius: 10px !important;
}

:deep(.v-field--variant-outlined .v-field__outline__start) {
  border-radius: 10px 0 0 10px !important;
}

:deep(.v-field--variant-outlined .v-field__outline__end) {
  border-radius: 0 10px 10px 0 !important;
}

:deep(.v-card) {
  color: var(--fg) !important;
}

:deep(.v-card-title),
:deep(.v-card-text),
:deep(.text-h4),
:deep(.text-h6),
:deep(.text-body-2) {
  color: var(--fg) !important;
}

:deep(.text-medium-emphasis) {
  color: var(--text-secondary) !important;
}

:deep(.v-tab) {
  color: var(--text-secondary) !important;
}

:deep(.v-tab--selected) {
  color: var(--primary) !important;
}

:deep(.v-field__input) {
  color: var(--fg) !important;
}

:deep(.v-label) {
  color: var(--text-secondary) !important;
}

:deep(.v-field) {
  background: var(--input-bg) !important;
}

:deep(.v-field--focused) {
  background: var(--input-focus-bg) !important;
}

/* Responsive button sizing */
@media (max-width: 500px) {
  :deep(.v-btn.v-btn--size-x-large) {
    font-size: 0.9375rem;
    min-height: 48px;
    padding: 0 20px;
  }
}

.login-footer {
  margin-top: 1.5rem;
}

@media (max-width: 500px) {
  .login-footer {
    margin-top: 1rem;
  }

  /* inline flow instead of the d-flex row, so a wrapped line keeps the icon
     at its start rather than on a line of its own */
  .login-footer .text-caption {
    display: block !important;
    font-size: 0.6875rem;
    text-wrap: balance;
  }

  .ohf-icon {
    display: inline-block;
    vertical-align: middle;
  }
}

.ohf-footer-link {
  text-decoration: none;
  color: inherit;
  transition: opacity 0.2s;
}

.ohf-footer-link:hover {
  opacity: 0.7;
}

.ohf-icon {
  height: 16px;
  aspect-ratio: 240 / 356;
  flex-shrink: 0;
  background-color: currentColor;
  mask: url("@/assets/open-home-foundation-icon.svg") center / contain no-repeat;
}

@media (max-width: 500px) {
  .ohf-icon {
    height: 14px;
  }
}

.ohf-text {
  margin-left: 4px;
}

@media (max-width: 500px) {
  .ohf-text {
    margin-left: 3px;
  }
}

/* QR Scanner styles */
.qr-scanner-card {
  background: #ffffff !important;
  border: 1px solid rgba(0, 0, 0, 0.1) !important;
}

.qr-scanner-card :deep(.v-card-title) {
  color: #000000 !important;
}

.qr-scanner-card :deep(.text-medium-emphasis) {
  color: rgba(0, 0, 0, 0.6) !important;
}

@media (prefers-color-scheme: dark) {
  .qr-scanner-card {
    background: #232323 !important;
    border: 1px solid rgba(255, 255, 255, 0.08) !important;
  }

  .qr-scanner-card :deep(.v-card-title) {
    color: #ffffff !important;
  }

  .qr-scanner-card :deep(.text-medium-emphasis) {
    color: rgba(255, 255, 255, 0.7) !important;
  }
}

.qr-scanner-content {
  padding: 16px 24px 24px;
}

.qr-scanner-wrapper {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 12px;
  overflow: hidden;
  background: #000;
}

.qr-scanner-wrapper :deep(video) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
