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
                    :error-messages="loginError"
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
                  :loading="isAuthenticating"
                  :disabled="!username.trim() || !password.trim()"
                  @click="login"
                >
                  {{ $t("login.sign_in", "Sign In") }}
                </v-btn>

                <!-- Home Assistant OAuth Button -->
                <v-btn
                  v-if="hasHomeAssistantAuth"
                  variant="outlined"
                  size="x-large"
                  block
                  rounded="lg"
                  class="text-none oauth-btn mt-4"
                  :loading="isAuthenticating"
                  @click="loginWithHomeAssistant"
                >
                  <img
                    src="@/assets/home-assistant-logo.svg"
                    alt="Home Assistant"
                    width="24"
                    height="24"
                    style="margin-right: 8px"
                  />
                  {{
                    $t("login.sign_in_with_ha", "Sign in with Home Assistant")
                  }}
                </v-btn>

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
import { api, ConnectionLostError, ConnectionState } from "@/plugins/api";
import type {
  AuthProvider,
  ServerInfoMessage,
  User,
} from "@/plugins/api/interfaces";
import {
  clearGuestSessionEnded,
  DASHBOARD_VIEWER_PATH_STORAGE_KEY,
  getGuestSessionEnded,
  GUEST_REMOTE_ID_STORAGE_KEY,
  GUEST_SERVER_ADDRESS_STORAGE_KEY,
  type GuestSessionKind,
  PENDING_JOIN_CODE_STORAGE_KEY,
  PENDING_JOIN_TYPE_STORAGE_KEY,
} from "@/helpers/guest_session";
import {
  connectDashboardViewer,
  type DashboardConnectionFailure,
  type DashboardConnectionTarget,
  type DashboardConnectors,
  getDashboardConnectionTarget,
} from "@/helpers/dashboard_connection";
import { sanitizeDashboardViewerPath } from "@/helpers/dashboard_viewer_access";
import {
  canReturnExternalLogin,
  type ExternalLoginResult,
  getExternalLoginReturnPath,
  listenForExternalLogin,
  savePendingExternalLogin,
  takeExternalLoginReturn,
} from "@/helpers/external_login";
import { createCodeChallenge, createCodeVerifier } from "@/helpers/pkce";
import { claimHomeAssistantMainWindow } from "@/helpers/embedded";
import { isWebUrl } from "@/helpers/utils";
import {
  createLocalConnectionIdentity,
  createRemoteConnectionIdentity,
} from "@/helpers/connection_identity";
import {
  hasHomeAssistantIngressPath,
  isHomeAssistantIngressSession,
} from "@/helpers/ingress";
import type { ITransport } from "@/plugins/remote/transport";
import { authManager } from "@/plugins/auth";
import { remoteConnectionManager } from "@/plugins/remote";
import { httpProxyBridge } from "@/plugins/remote/http-proxy";
import SegmentedCodeInput from "@/components/SegmentedCodeInput.vue";
import { REMOTE_ID_GROUPS, splitCode } from "@/helpers/segmented_code";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { until } from "@vueuse/core";
import { useI18n } from "vue-i18n";
import { QrcodeStream } from "vue-qrcode-reader";
import { useRouter } from "vue-router";

const { t } = useI18n();
const router = useRouter();

// Storage keys
const STORAGE_KEY_SERVER_ADDRESS = "mass_server_address";
const STORAGE_KEY_REMOTE_ID = "mass_remote_id";

// Props and emits
const emit = defineEmits<{
  (e: "connected", transport: ITransport): void;
  (
    e: "authenticated",
    credentials: {
      username?: string;
      password?: string;
      token?: string;
      user?: User;
    },
  ): void;
  (e: "local-connect", serverAddress: string): void;
}>();

// Detect hosting context
const isRemoteOnlyMode = computed(() => {
  // Check if running on app.music-assistant.io
  if (window.location.hostname === "app.music-assistant.io") {
    return true;
  }
  // Check for remote=1 query parameter (for testing/development)
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get("remote") === "1";
});

const isIngressMode = computed(() =>
  isHomeAssistantIngressSession(api.serverInfo.value),
);

const isHostedWithAPI = ref(false);

const showServerAddressInput = computed(() => {
  // Only show server address input when:
  // 1. NOT in remote-only mode (app.music-assistant.io)
  // 2. NOT hosted with the API (development mode with vite dev server)
  return !isRemoteOnlyMode.value && !isHostedWithAPI.value;
});

/**
 * Check if the frontend is hosted on the same server as the API
 * by attempting to fetch the /info endpoint
 */
const checkIfHostedWithAPI = async (): Promise<boolean> => {
  if (isRemoteOnlyMode.value) {
    return false;
  }

  // Development mode: if running with common Vite dev server ports,
  // we're likely running the Vite dev server, not hosted with API
  const commonPorts = ["8094", "8095"];
  if (commonPorts.includes(window.location.port)) {
    // fast lane: assume hosted with API
    return true;
  }

  try {
    const baseUrl =
      window.location.origin + window.location.pathname.replace(/\/$/, "");
    const response = await fetch(`${baseUrl}/info`, {
      method: "GET",
      signal: AbortSignal.timeout(2000), // 2 second timeout
    });

    if (!response.ok) {
      return false;
    }

    // Verify it's actually a Music Assistant server by checking the response
    const data = await response.json();
    // MA server info endpoint should have certain fields
    const isMusicAssistant =
      data &&
      (data.server_id ||
        data.server_version ||
        data.min_supported_server_version);

    return isMusicAssistant;
  } catch (error) {
    return false;
  }
};

// UI State
type Step =
  | "auto-connect"
  | "select-mode"
  | "login"
  | "connecting"
  | "reconnecting"
  | "guest-ended"
  | "error";
const step = ref<Step>("auto-connect");
const guestSessionEndedKind = ref<GuestSessionKind | null>(null);
const showLoginUI = ref(false);

// Connection state
const serverAddress = ref("");
const remoteIdParts = ref(["", "", "", ""]);
const remoteIdLayout = REMOTE_ID_GROUPS.map((length) => ({ length }));
const remoteId = computed(() => remoteIdParts.value.join(""));
// every group of the remote ID is filled in
const remoteIdComplete = computed(() =>
  remoteIdParts.value.every((p, i) => p.length === REMOTE_ID_GROUPS[i]),
);

// QR Scanner state
const showQrScanner = ref(false);
const qrScannerError = ref<string | null>(null);
const isConnecting = ref(false);
const connectionError = ref<string | null>(null);
// Overrides the error step's headline when the failure isn't a connection failure.
const connectionErrorTitle = ref<string | null>(null);
// Verbatim server-supplied reason shown under connectionError; not localized.
const connectionErrorDetail = ref<string | null>(null);
// Why each way to connect a dashboard viewer failed, one line per way.
const connectionErrorReasons = ref<string[]>([]);
const connectionStatusMessage = ref("");
const isRemoteConnection = ref(false);
const connectedServerName = ref<string | null>(null);

// Login state
const username = ref("");
const password = ref("");
const showPassword = ref(false);
const isAuthenticating = ref(false);
const loginError = ref<string | null>(null);

// Auth providers state
const authProviders = ref<AuthProvider[]>([]);
const homeAssistantProvider = computed(() =>
  authProviders.value.find((p) => p.provider_id === "homeassistant"),
);
// Home Assistant can return to the remote app itself when it is reachable from
// the internet, which then completes the sign-in (completeExternalLogin).
const canReturnToRemoteApp = computed(
  () =>
    isRemoteConnection.value &&
    !!homeAssistantProvider.value?.supports_remote_app &&
    canReturnExternalLogin(),
);
// Otherwise it returns to the server itself, which a remote connection can only
// reach through the server's External URL.
const hasHomeAssistantAuth = computed(
  () =>
    !!homeAssistantProvider.value &&
    (!isRemoteConnection.value ||
      canReturnToRemoteApp.value ||
      !!api.serverInfo.value?.external_url),
);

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

/**
 * Build WebSocket URL from current page URL
 */
const getWebSocketUrlFromLocation = (): string => {
  const loc = window.location;
  const protocol = loc.protocol === "https:" ? "wss:" : "ws:";
  // Remove any trailing slash and hash
  const basePath = loc.pathname.replace(/\/$/, "").split("#")[0];
  // Don't add /ws if already present
  if (basePath.endsWith("/ws")) {
    return `${protocol}//${loc.host}${basePath}`;
  }
  return `${protocol}//${loc.host}${basePath}/ws`;
};

/**
 * Build WebSocket URL from a server address
 */
const buildWebSocketUrl = (address: string): string => {
  try {
    const url = new URL(address);
    const protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const basePath = url.pathname.replace(/\/$/, "");
    // Don't add /ws if already present
    if (basePath.endsWith("/ws")) {
      return `${protocol}//${url.host}${basePath}`;
    }
    return `${protocol}//${url.host}${basePath}/ws`;
  } catch {
    // If it's not a valid URL, try to build one
    const cleanAddress = address.replace(/\/$/, "");
    if (cleanAddress.startsWith("ws://") || cleanAddress.startsWith("wss://")) {
      return cleanAddress.endsWith("/ws") ? cleanAddress : `${cleanAddress}/ws`;
    }
    const protocol = cleanAddress.startsWith("https://") ? "wss:" : "ws:";
    const host = cleanAddress.replace(/^https?:\/\//, "");
    // Check if host already has /ws
    if (host.endsWith("/ws")) {
      return `${protocol}//${host}`;
    }
    return `${protocol}//${host}/ws`;
  }
};

/**
 * Try to connect to a WebSocket URL with timeout
 */
const tryConnect = async (
  wsUrl: string,
  timeoutMs: number = 5000,
): Promise<boolean> => {
  console.debug(`[Login] Trying to connect to: ${wsUrl}`);

  return new Promise((resolve) => {
    const ws = new WebSocket(wsUrl);
    const timeout = setTimeout(() => {
      ws.close();
      resolve(false);
    }, timeoutMs);

    ws.onopen = () => {
      clearTimeout(timeout);
      ws.close();
      resolve(true);
    };

    ws.onerror = () => {
      clearTimeout(timeout);
      resolve(false);
    };

    ws.onclose = () => {
      clearTimeout(timeout);
    };
  });
};

type StoredTokenAuthResult =
  "authenticated" | "failed" | "guest-session-ended" | "reloading";

/**
 * Try to authenticate with stored token after connection
 *
 * :param token: Token to use instead of the stored one; passing it also skips
 *     the cleanup of a rejected stored session.
 * :return: The outcome; only "failed" leaves the caller anything to do, as
 *     every other outcome has already taken over the tab.
 */
const tryStoredTokenAuth = async (
  token?: string,
): Promise<StoredTokenAuthResult> => {
  const authToken = token || authManager.getToken();
  if (!authToken) {
    return "failed";
  }

  try {
    connectionStatusMessage.value = t(
      "login.authenticating",
      "Authenticating...",
    );

    const result = await api.authenticateWithToken(authToken);
    emit("authenticated", { token: authToken, user: result.user });
    return "authenticated";
  } catch (error) {
    // a blip says nothing about token validity; reconnect flow will retry
    if (token || error instanceof ConnectionLostError) return "failed";

    const ended = authManager.endRejectedGuestSession();
    switch (ended.outcome) {
      case "no-guest-session":
        authManager.clearAuth();
        return "failed";
      case "own-session-restored":
        return "reloading";
      case "ended":
        showGuestSessionEnded(ended.kind);
        return "guest-session-ended";
    }
  }
};

/**
 * Try to authenticate with a guest code (exchange for JWT)
 * This is the new short code system for party guest access
 *
 * The `error` of a rejected exchange is the server's reason (rate limited,
 * invalid or expired code), localized to the connection's locale; callers
 * surface it as detail alongside their own message.
 */
const tryGuestCodeAuth = async (
  code: string,
): Promise<{ authenticated: boolean; error?: string }> => {
  if (!code) {
    return { authenticated: false };
  }

  try {
    connectionStatusMessage.value = t(
      "login.authenticating",
      "Authenticating...",
    );

    // Exchange the short code for a JWT token via auth/code API
    const result = await api.sendCommand<{
      success: boolean;
      access_token?: string;
      user?: { user_id: string; username: string; role: string };
      error?: string;
      translation_key?: string;
    }>("auth/join_code/exchange", { code: code.toUpperCase() });

    if (!result.success || !result.access_token) {
      console.error("[Login] Guest code exchange failed:", result.error);
      return { authenticated: false, error: result.error };
    }

    authManager.setToken(result.access_token);

    // Authenticate the WebSocket session with the JWT
    const authResult = await api.authenticateWithToken(result.access_token);

    // Emit authenticated event - App.vue will handle the rest
    emit("authenticated", {
      token: result.access_token,
      user: authResult.user,
    });
    return { authenticated: true };
  } catch (error) {
    console.error("[Login] Guest code authentication failed:", error);
    authManager.clearGuestSession();
    return {
      authenticated: false,
      error: error instanceof Error ? error.message : undefined,
    };
  }
};

/**
 * Exchange a dashboard code (same code system as guest join codes) for a JWT,
 * then pin the session to its dashboard route and clean up the URL.
 */
const completeDashboardAuth = async (
  dashboardCode: string,
  rawPath: string | null,
): Promise<boolean> => {
  const path = sanitizeDashboardViewerPath(rawPath);
  if (!(await tryGuestCodeAuth(dashboardCode)).authenticated) {
    return false;
  }

  sessionStorage.setItem(DASHBOARD_VIEWER_PATH_STORAGE_KEY, path);
  await router.replace(path);

  const urlParams = new URLSearchParams(window.location.search);
  urlParams.delete("remote_id");
  urlParams.delete("local_url");
  urlParams.delete("dashboard");
  urlParams.delete("path");
  const queryString = urlParams.toString();
  window.history.replaceState(
    {},
    "",
    window.location.origin +
      window.location.pathname +
      (queryString ? `?${queryString}` : "") +
      window.location.hash,
  );

  return true;
};

// The connection attempt of a dashboard viewer that waits for the server.
let pendingConnection: {
  resolve: (connected: boolean) => void;
  reject: (error: unknown) => void;
} | null = null;

const dashboardConnectors: DashboardConnectors = {
  direct: {
    async connect(address, timeoutMs) {
      // App.vue waits for this too; on a first visit it can outlast the timeout
      await httpProxyBridge.ensureReady();
      if (step.value !== "connecting") return false;
      emit("local-connect", address);
      return waitForDashboardServer(timeoutMs);
    },
    disconnect() {
      api.disconnect();
      authManager.setBaseUrl("");
    },
  },
  remote: {
    async connect(remoteId, timeoutMs) {
      const transport = await connectRemote(remoteId);
      if (!transport) return false;
      emit("connected", transport);
      return waitForDashboardServer(timeoutMs);
    },
    disconnect() {
      remoteConnectionManager.disconnect();
      api.disconnect();
    },
  },
};

/**
 * Connect a dashboard viewer to its server, or show why no way to connect worked.
 *
 * :param target: Where the server can be found.
 * :return: True once connected; otherwise the screen already shows what is next.
 */
async function connectDashboard(
  target: DashboardConnectionTarget,
): Promise<boolean> {
  connectionStatusMessage.value = t(
    "login.connecting_remote_party",
    "Connecting to party...",
  );
  if (target.remoteId) setRemoteIdFromString(target.remoteId);
  step.value = "connecting";

  const result = await connectDashboardViewer(
    target,
    dashboardConnectors,
    () => step.value !== "connecting",
  );
  if (result.status === "failed") {
    showDashboardConnectionFailed(target, result.failures);
  }
  return result.status === "connected";
}

/**
 * Wait for the server to answer. False when cancelled; rejects with the reason
 * when the connection fails.
 */
function waitForDashboardServer(timeoutMs: number): Promise<boolean> {
  return new Promise<boolean>((resolve, reject) => {
    pendingConnection = { resolve, reject };
    void waitForApiConnection(timeoutMs).then((connected) =>
      connected
        ? resolve(true)
        : reject(new Error("Timeout waiting for the server")),
    );
  }).finally(() => {
    pendingConnection = null;
  });
}

function showDashboardConnectionFailed(
  target: DashboardConnectionTarget,
  failures: DashboardConnectionFailure[],
): void {
  connectionErrorTitle.value = t(
    "login.dashboard_failed_title",
    "This display can't reach Music Assistant",
  );
  connectionError.value = failures.includes("remote_not_set_up")
    ? t(
        "login.dashboard_failed_message_no_remote",
        "Turn on Remote Access or give Music Assistant an address that starts with https://, then show the dashboard again.",
      )
    : t(
        "login.dashboard_failed_message",
        "Give Music Assistant an address that starts with https://, then show the dashboard again.",
      );
  const reasons: Record<DashboardConnectionFailure, string> = {
    direct_blocked: t(
      "login.dashboard_direct_blocked",
      "Direct connection: blocked by this display",
    ),
    direct_unreachable: t(
      "login.dashboard_direct_unreachable",
      { address: target.localUrl },
      "Direct connection: no answer from {address}",
    ),
    remote_unsupported: t(
      "login.dashboard_remote_unsupported",
      "Remote Access: not supported by this display",
    ),
    remote_failed: t(
      "login.dashboard_remote_failed",
      "Remote Access: could not connect to your server",
    ),
    remote_not_set_up: t(
      "login.dashboard_remote_not_set_up",
      "Remote Access: not set up",
    ),
  };
  connectionErrorReasons.value = failures.map((failure) => reasons[failure]);
  step.value = "error";
}

/**
 * Show the terminal screen for a guest session the server no longer accepts.
 *
 * :param kind: The kind of guest session that ended.
 */
function showGuestSessionEnded(kind: GuestSessionKind): void {
  guestSessionEndedKind.value = kind;
  step.value = "guest-ended";
}

/**
 * Show the ended-guest-session screen if a previous attempt recorded one.
 *
 * :return: True when the screen was shown.
 */
function restoreGuestSessionEnded(): boolean {
  const kind = getGuestSessionEnded();
  if (!kind) return false;
  showGuestSessionEnded(kind);
  return true;
}

const dismissGuestSessionEnded = () => {
  clearGuestSessionEnded();
  guestSessionEndedKind.value = null;
  authManager.returnToFullApp();
};

type PendingGuestAuthResult = "none" | "authenticated" | "failed";

const clearPendingGuestAuth = () => {
  sessionStorage.removeItem(PENDING_JOIN_CODE_STORAGE_KEY);
  sessionStorage.removeItem(PENDING_JOIN_TYPE_STORAGE_KEY);
};

const setPendingGuestAuth = (code: string, type: "local" | "remote") => {
  sessionStorage.setItem(PENDING_JOIN_CODE_STORAGE_KEY, code);
  sessionStorage.setItem(PENDING_JOIN_TYPE_STORAGE_KEY, type);
};

function hasGuestConnectionContext(): boolean {
  return (
    authManager.isGuestAccessSession() ||
    authManager.isDashboardViewer() ||
    sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY) !== null ||
    new URLSearchParams(window.location.search).has("join") ||
    new URLSearchParams(window.location.search).has("dashboard")
  );
}

function rememberServerAddress(address: string): void {
  if (hasGuestConnectionContext()) {
    sessionStorage.setItem(GUEST_SERVER_ADDRESS_STORAGE_KEY, address);
    return;
  }
  localStorage.setItem(STORAGE_KEY_SERVER_ADDRESS, address);
}

function rememberRemoteId(remoteId: string): void {
  if (hasGuestConnectionContext()) {
    sessionStorage.setItem(GUEST_REMOTE_ID_STORAGE_KEY, remoteId);
    return;
  }
  localStorage.setItem(STORAGE_KEY_REMOTE_ID, remoteId);
}

function getStoredServerAddress(): string | null {
  if (hasGuestConnectionContext()) {
    const guestAddress = sessionStorage.getItem(
      GUEST_SERVER_ADDRESS_STORAGE_KEY,
    );
    if (guestAddress) return guestAddress;
  }
  return localStorage.getItem(STORAGE_KEY_SERVER_ADDRESS);
}

function getStoredRemoteId(): string | null {
  if (hasGuestConnectionContext()) {
    const guestRemoteId = sessionStorage.getItem(GUEST_REMOTE_ID_STORAGE_KEY);
    if (guestRemoteId) return guestRemoteId;
  }
  return (
    remoteConnectionManager.getStoredRemoteId() ||
    localStorage.getItem(STORAGE_KEY_REMOTE_ID)
  );
}

function connectRemote(remoteId: string): Promise<ITransport | null> {
  return hasGuestConnectionContext()
    ? remoteConnectionManager.connectRemote(remoteId, { remember: false })
    : remoteConnectionManager.connectRemote(remoteId);
}

/** Keep where the server was found; only a known local address is picked up after a reload. */
function rememberDashboardConnection({
  localUrl,
  remoteId,
}: DashboardConnectionTarget): void {
  if (!localUrl) return;
  rememberServerAddress(localUrl);
  if (remoteId) rememberRemoteId(remoteId);
}

/** Where the dashboard viewer of this tab found its server, for a reload. */
function getRememberedDashboardConnection(): DashboardConnectionTarget | null {
  const localUrl = sessionStorage.getItem(GUEST_SERVER_ADDRESS_STORAGE_KEY);
  if (!authManager.isDashboardViewer() || !localUrl) return null;
  return {
    localUrl,
    remoteId: sessionStorage.getItem(GUEST_REMOTE_ID_STORAGE_KEY),
  };
}

function promoteGuestConnectionContext(): void {
  const guestAddress = sessionStorage.getItem(GUEST_SERVER_ADDRESS_STORAGE_KEY);
  if (guestAddress) {
    localStorage.setItem(STORAGE_KEY_SERVER_ADDRESS, guestAddress);
  }
  sessionStorage.removeItem(GUEST_SERVER_ADDRESS_STORAGE_KEY);
  sessionStorage.removeItem(GUEST_REMOTE_ID_STORAGE_KEY);
}

function cleanGuestJoinUrl(
  urlParams = new URLSearchParams(window.location.search),
): void {
  urlParams.delete("remote_id");
  urlParams.delete("join");
  const queryString = urlParams.toString();
  const cleanUrl =
    window.location.origin +
    window.location.pathname +
    (queryString ? `?${queryString}` : "") +
    "#/guest";
  window.history.replaceState({}, "", cleanUrl);
  void router.replace({ name: "guest" });
}

const tryPendingGuestAuth = async (): Promise<PendingGuestAuthResult> => {
  const code = sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY);
  if (!code) {
    return "none";
  }

  if (await tryExistingSessionForGuestJoin()) {
    clearPendingGuestAuth();
    return "authenticated";
  }

  const codeAuth = await tryGuestCodeAuth(code);
  if (codeAuth.authenticated) {
    clearPendingGuestAuth();
    return "authenticated";
  }

  clearPendingGuestAuth();
  authManager.clearGuestSession();
  // The code was rejected, not the connection: headline the join failure and
  // let the server's reason stand as the only detail.
  connectionErrorTitle.value = t(
    "login.error_party_auth_failed",
    "Couldn't join the party",
  );
  connectionError.value = null;
  connectionErrorDetail.value = codeAuth.error ?? null;
  step.value = "error";
  return "failed";
};

async function tryExistingSessionForGuestJoin(): Promise<boolean> {
  if (
    isIngressMode.value &&
    sessionStorage.getItem(PENDING_JOIN_TYPE_STORAGE_KEY) === "local"
  ) {
    const user = await getIngressUser();
    if (!user) return false;

    promoteGuestConnectionContext();
    emit("authenticated", { user });
    return true;
  }

  const connectionIdentity = getPendingGuestConnectionIdentity();
  if (!connectionIdentity) return false;
  const token = authManager.getPersistentToken(connectionIdentity);
  if (!token) return false;

  try {
    connectionStatusMessage.value = t(
      "login.authenticating",
      "Authenticating...",
    );
    const result = await api.authenticateWithToken(token);
    promoteGuestConnectionContext();
    emit("authenticated", { token, user: result.user });
    return true;
  } catch {
    return false;
  }
}

/**
 * Try to authenticate in ingress mode (no credentials needed)
 */
const tryIngressAuth = async (): Promise<boolean> => {
  const user = await getIngressUser();
  if (!user) return false;

  emit("authenticated", { user });
  return true;
};

async function getIngressUser(): Promise<User | undefined> {
  try {
    connectionStatusMessage.value = t(
      "login.authenticating",
      "Authenticating...",
    );
    return (await api.getCurrentUserInfo()) || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Smart auto-connect logic
 */
const autoConnect = async () => {
  step.value = "auto-connect";
  connectionStatusMessage.value = t(
    "login.checking_stored",
    "Checking for saved connection...",
  );

  // A sign-in returning from its identity provider goes first, and its code
  // (taken from the URL here) is never mistaken for a token below.
  const externalLogin = takeExternalLoginReturn();
  if (externalLogin) {
    await completeExternalLogin(externalLogin);
    return;
  }

  // Check for auth code from setup flow in URL
  const urlParams = new URLSearchParams(window.location.search);
  const authCode = urlParams.get("code");
  const urlRemoteId = urlParams.get("remote_id");
  // Guest code is the short code (e.g., "ABCD1234") exchanged for JWT
  const urlJoinCode = urlParams.get("join");
  // Dashboard code: same short-code exchange as a guest join, but for a Chromecast dashboard session; carries its own destination route.
  const urlDashboardCode = urlParams.get("dashboard");

  // A guest session the server ended has nothing left to auto-connect with, so
  // keep explaining that instead of falling through to the sign-in form. A fresh
  // code in the URL supersedes it: that is the recovery we asked the guest for.
  if (urlJoinCode || urlDashboardCode) {
    clearGuestSessionEnded();
  } else if (restoreGuestSessionEnded()) {
    return;
  }

  // Also check for pending guest code from sessionStorage (survives SW reload)
  const pendingJoinCode = sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY);
  const pendingJoinType = sessionStorage.getItem(PENDING_JOIN_TYPE_STORAGE_KEY);
  const storedRemoteIdForPending =
    sessionStorage.getItem(GUEST_REMOTE_ID_STORAGE_KEY) ||
    localStorage.getItem(STORAGE_KEY_REMOTE_ID);

  // Determine the effective guest code and remote ID
  // Priority: URL params > sessionStorage (for reload recovery)
  let effectiveJoinCode = urlJoinCode || null;
  let effectiveRemoteId = urlRemoteId;

  // If no guest code in URL but we have a pending one in sessionStorage, use that
  // This handles the case where SW reload cleared the URL but code was stored
  if (
    !effectiveJoinCode &&
    pendingJoinCode &&
    pendingJoinType !== "local" &&
    storedRemoteIdForPending
  ) {
    effectiveJoinCode = pendingJoinCode;
    effectiveRemoteId = storedRemoteIdForPending;
  }

  if (effectiveRemoteId && effectiveJoinCode) {
    const cleanRemoteId = effectiveRemoteId
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");

    if (cleanRemoteId.length === 26) {
      setPendingGuestAuth(effectiveJoinCode, "remote");
      rememberRemoteId(cleanRemoteId);
      cleanGuestJoinUrl();

      connectionStatusMessage.value = t(
        "login.connecting_remote_party",
        "Connecting to party...",
      );

      try {
        setRemoteIdFromString(cleanRemoteId);
        step.value = "connecting";

        const transport = await connectRemote(cleanRemoteId);
        if (!transport) return;

        // Connection established, emit connected event
        emit("connected", transport);

        // Wait for API to be ready
        const apiConnected = await waitForApiConnection(15000);

        if (apiConnected) {
          const pendingGuestAuthResult = await tryPendingGuestAuth();
          if (pendingGuestAuthResult === "authenticated") {
            return; // Success - App.vue will complete initialization
          }
          if (pendingGuestAuthResult === "failed") return;
        }

        // Keep the pending code so the user can retry the connection.
        connectionError.value = t(
          "login.connection_failed",
          "Connection failed",
        );
        step.value = "error";
        return;
      } catch (error) {
        console.error("[Login] Remote party connection failed:", error);
        connectionError.value =
          error instanceof Error
            ? error.message
            : t("login.error_unknown", "Unknown error occurred");
        step.value = "error";
        return;
      }
    }
  }

  // Dashboard viewer on the hosted app (e.g. a Chromecast iframe); unlike guest codes, a mid-connection SW reload isn't recovered - re-cast for a fresh code.
  const viewerTarget = urlDashboardCode
    ? getDashboardConnectionTarget(urlParams, isRemoteOnlyMode.value)
    : null;
  if (urlDashboardCode && viewerTarget) {
    if (!(await connectDashboard(viewerTarget))) return;

    if (await completeDashboardAuth(urlDashboardCode, urlParams.get("path"))) {
      rememberDashboardConnection(viewerTarget);
      return; // Success - App.vue will complete initialization
    }

    connectionError.value = t("login.connection_failed", "Connection failed");
    step.value = "error";
    return;
  }

  // If remote_id is in URL, pre-fill and auto-connect (when in remote-only mode).
  // This also serves as a fallback when both remote_id and join are present but
  // the combined handler above didn't succeed (e.g., connection error).
  let urlRemoteIdForAutoConnect: string | null = null;
  if (urlRemoteId) {
    console.debug("[Login] Found remote_id in URL:", urlRemoteId);
    const cleanRemoteId = urlRemoteId.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (cleanRemoteId.length === 26) {
      setRemoteIdFromString(cleanRemoteId);
      urlRemoteIdForAutoConnect = cleanRemoteId;
      // Store the join code in sessionStorage so the remote-only auto-connect
      // path can pick it up after establishing the WebRTC connection.
      if (urlJoinCode) {
        setPendingGuestAuth(urlJoinCode, "remote");
        rememberRemoteId(cleanRemoteId);
        cleanGuestJoinUrl(urlParams);
      } else {
        urlParams.delete("remote_id");
        const queryString = urlParams.toString();
        const newUrl =
          window.location.origin +
          window.location.pathname +
          (queryString ? `?${queryString}` : "") +
          window.location.hash;
        window.history.replaceState({}, "", newUrl);
      }
    }
  }

  // Handle auth code from OAuth flow (long codes, not 8-character guest codes)
  if (authCode && authCode.length > 8) {
    // Store the token and clean up the URL
    authManager.setToken(authCode);
    urlParams.delete("code");
    const queryString = urlParams.toString();
    const newUrl =
      window.location.origin +
      window.location.pathname +
      (queryString ? "?" + queryString : "") +
      window.location.hash;
    window.history.replaceState({}, "", newUrl);
  }

  // Handle local guest code (no remote_id, just the join code)
  if (urlJoinCode && !urlRemoteId) {
    setPendingGuestAuth(urlJoinCode, "local");

    cleanGuestJoinUrl(urlParams);

    // Check if we're hosted with the API
    isHostedWithAPI.value = await checkIfHostedWithAPI();

    if (isHostedWithAPI.value) {
      connectionStatusMessage.value = t(
        "login.connecting_local_party",
        "Connecting to party...",
      );

      try {
        const address =
          window.location.origin + window.location.pathname.replace(/\/$/, "");
        serverAddress.value = address;

        emit("local-connect", address);
        rememberServerAddress(address);

        if (await waitForApiConnection()) {
          const pendingGuestAuthResult = await tryPendingGuestAuth();
          if (pendingGuestAuthResult === "authenticated") {
            return; // Success - App.vue will take over
          }
          if (pendingGuestAuthResult === "failed") {
            return;
          }
        }

        connectionError.value = t(
          "login.connection_failed",
          "Connection failed",
        );
        step.value = "error";
        return;
      } catch (error) {
        console.error("[Login] Local party connection failed:", error);
        connectionError.value =
          error instanceof Error
            ? error.message
            : t("login.error_unknown", "Unknown error occurred");
        step.value = "error";
        return;
      }
    }
  }

  if (urlDashboardCode && !urlRemoteId) {
    isHostedWithAPI.value = await checkIfHostedWithAPI();

    if (isHostedWithAPI.value) {
      connectionStatusMessage.value = t(
        "login.connecting_local_party",
        "Connecting to party...",
      );

      try {
        const address =
          window.location.origin + window.location.pathname.replace(/\/$/, "");
        serverAddress.value = address;

        emit("local-connect", address);

        if (await waitForApiConnection()) {
          if (
            await completeDashboardAuth(urlDashboardCode, urlParams.get("path"))
          ) {
            return; // Success - App.vue will take over
          }
        }

        connectionError.value = t(
          "login.connection_failed",
          "Connection failed",
        );
        step.value = "error";
        return;
      } catch (error) {
        console.error("[Login] Local dashboard connection failed:", error);
        connectionError.value =
          error instanceof Error
            ? error.message
            : t("login.error_unknown", "Unknown error occurred");
        step.value = "error";
        return;
      }
    }
  }

  // Check if we're hosted with the API
  isHostedWithAPI.value = await checkIfHostedWithAPI();

  let currentHostConnected = false;
  if (hasHomeAssistantIngressPath()) {
    connectionStatusMessage.value = t(
      "login.connecting_ingress",
      "Connecting via Home Assistant...",
    );

    const address =
      window.location.origin + window.location.pathname.replace(/\/$/, "");
    serverAddress.value = address;

    emit("local-connect", address);
    currentHostConnected = await waitForApiConnection();
  }

  // If in remote-only mode, skip all local connection attempts
  if (isRemoteOnlyMode.value) {
    const storedRemoteId = getStoredRemoteId();

    // Check for pending guest code - if present, don't use stored token
    const hasPendingGuestCode = sessionStorage.getItem(
      PENDING_JOIN_CODE_STORAGE_KEY,
    );

    if (hasPendingGuestCode && storedRemoteId) {
      // Try to complete the guest auth flow after SW reload
      connectionStatusMessage.value = t(
        "login.connecting_remote_party",
        "Connecting to party...",
      );

      try {
        setRemoteIdFromString(storedRemoteId);
        step.value = "connecting";

        const transport = await connectRemote(storedRemoteId);
        if (!transport) return;
        emit("connected", transport);

        if (await waitForApiConnection(15000)) {
          const pendingGuestAuthResult = await tryPendingGuestAuth();
          if (pendingGuestAuthResult === "authenticated") {
            return;
          }
          if (pendingGuestAuthResult === "failed") {
            return;
          }
        }

        clearPendingGuestAuth();
        connectionErrorTitle.value = t(
          "login.error_party_auth_failed",
          "Couldn't join the party",
        );
        connectionError.value = null;
        step.value = "error";
        return;
      } catch (error) {
        console.error("[Login] Pending guest code recovery error:", error);
        // Fall through to show login form
      }
    } else if (hasPendingGuestCode) {
      clearPendingGuestAuth();
    }

    // A dashboard viewer reloading within its session
    const rememberedTarget = getRememberedDashboardConnection();
    if (rememberedTarget && !hasPendingGuestCode) {
      if (await connectDashboard(rememberedTarget)) await tryStoredTokenAuth();
      return;
    }

    // Use stored token for auto-login (only if no pending guest code)
    const storedToken = hasPendingGuestCode ? null : authManager.getToken();

    // Auto-connect if we have remote_id from URL (from portal redirect)
    // or if we have stored credentials
    const remoteIdToConnect =
      urlRemoteIdForAutoConnect ||
      (storedRemoteId && storedToken ? storedRemoteId : null);

    if (remoteIdToConnect) {
      console.debug(
        "[Login] Auto-connecting to remote:",
        remoteIdToConnect,
        urlRemoteIdForAutoConnect ? "(from URL)" : "(from storage)",
      );
      connectionStatusMessage.value = t(
        "login.connecting_remote",
        "Connecting to remote server...",
      );
      setRemoteIdFromString(remoteIdToConnect);

      try {
        const cleanRemoteId = remoteIdToConnect.trim().toUpperCase();
        const transport = await connectRemote(cleanRemoteId);
        if (!transport) return;

        emit("connected", transport);

        if (await waitForApiConnection()) {
          // Try to authenticate with stored token (if available)
          if (storedToken) {
            const storedTokenAuth = await tryStoredTokenAuth();
            if (storedTokenAuth === "authenticated") {
              console.info("[Login] Remote auto-login successful!");
            }
            if (storedTokenAuth !== "failed") return;
          }
        }

        // No token or token auth failed, show login form
        console.debug("[Login] Showing login form for remote connection");
        connectedServerName.value = `Remote: ${cleanRemoteId}`;
        isRemoteConnection.value = true;
        await fetchAuthProviders();
        step.value = "login";
        return;
      } catch (error) {
        // Fall through to show selection screen
      }
    } else if (storedRemoteId) {
      setRemoteIdFromString(storedRemoteId);
    }

    step.value = "select-mode";
    return;
  }

  // 1. If hosted with API, try connecting to current host first
  if (isHostedWithAPI.value || currentHostConnected) {
    connectionStatusMessage.value = t(
      "login.checking_local",
      "Checking local server...",
    );

    const storedToken = authManager.getToken();
    const localWsUrl = getWebSocketUrlFromLocation();

    if (currentHostConnected || (await tryConnect(localWsUrl, 3000))) {
      const address =
        window.location.origin + window.location.pathname.replace(/\/$/, "");
      serverAddress.value = address;

      if (!currentHostConnected) {
        emit("local-connect", address);
      }

      const apiConnected =
        currentHostConnected || (await waitForApiConnection());
      if (apiConnected && isIngressMode.value) {
        if (await tryIngressAuth()) {
          return; // Success - App.vue will take over
        }

        console.error("[Login] Ingress authentication failed");
        connectionError.value = t(
          "login.error_ingress_failed",
          "Couldn't sign in through Home Assistant",
        );
        step.value = "error";
        return;
      }

      rememberServerAddress(address);

      if (apiConnected) {
        const pendingGuestAuthResult = await tryPendingGuestAuth();
        if (pendingGuestAuthResult !== "none") {
          return;
        }

        if (storedToken) {
          const storedTokenAuth = await tryStoredTokenAuth();
          if (storedTokenAuth !== "failed") return;
        }
      }

      // Show login form for this server
      try {
        const url = new URL(address);
        connectedServerName.value = url.hostname;
      } catch {
        connectedServerName.value = address;
      }
      await fetchAuthProviders();
      step.value = "login";
      return;
    }
  }

  // 2. Try stored server address + token (for development mode)
  const storedAddress = getStoredServerAddress();
  const storedToken = authManager.getToken();

  if (storedAddress && storedToken) {
    connectionStatusMessage.value = t(
      "login.connecting_to_saved",
      "Connecting to saved server...",
    );

    const wsUrl = buildWebSocketUrl(storedAddress);
    if (await tryConnect(wsUrl)) {
      serverAddress.value = storedAddress;

      emit("local-connect", storedAddress);
      rememberServerAddress(storedAddress);

      if (await waitForApiConnection()) {
        const pendingGuestAuthResult = await tryPendingGuestAuth();
        if (pendingGuestAuthResult !== "none") {
          return;
        }

        const storedTokenAuth = await tryStoredTokenAuth();
        if (storedTokenAuth !== "failed") return;
      }

      // Token auth failed, show login form for this server
      try {
        const url = new URL(storedAddress);
        connectedServerName.value = url.hostname;
      } catch {
        connectedServerName.value = storedAddress;
      }
      await fetchAuthProviders();
      step.value = "login";
      return;
    }
  }

  // 3. Try stored server address without token (show login form)
  if (storedAddress) {
    connectionStatusMessage.value = t(
      "login.connecting_to_saved",
      "Connecting to saved server...",
    );

    const wsUrl = buildWebSocketUrl(storedAddress);
    if (await tryConnect(wsUrl)) {
      serverAddress.value = storedAddress;
      await performLocalConnect(storedAddress);
      return;
    }
  }

  // 4. Try stored remote ID + token (auto-connect remote)
  const storedRemoteId = getStoredRemoteId();
  const hasPendingJoinCode =
    sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY) !== null;
  if (storedRemoteId && storedToken && !hasPendingJoinCode) {
    connectionStatusMessage.value = t(
      "login.connecting_remote",
      "Connecting to remote server...",
    );
    setRemoteIdFromString(storedRemoteId);

    try {
      const cleanRemoteId = storedRemoteId.trim().toUpperCase();
      const transport = await connectRemote(cleanRemoteId);
      if (!transport) return;

      emit("connected", transport);

      if (await waitForApiConnection()) {
        const storedTokenAuth = await tryStoredTokenAuth();
        if (storedTokenAuth !== "failed") return;
      }

      // Token auth failed, show login form
      connectedServerName.value = `Remote: ${cleanRemoteId}`;
      isRemoteConnection.value = true;
      await fetchAuthProviders();
      step.value = "login";
      return;
    } catch {
      // Fall through to show selection screen
    }
  } else if (storedRemoteId) {
    setRemoteIdFromString(storedRemoteId);
  }

  // 5. No auto-connect possible, show selection screen
  step.value = "select-mode";
};

const waitForApiConnection = async (timeout = 10000): Promise<boolean> =>
  Boolean(await until(api.serverInfo).toBeTruthy({ timeout }));

/**
 * Set remote ID from a full string (e.g., from localStorage)
 */
const setRemoteIdFromString = (value: string) => {
  remoteIdParts.value = splitCode(value, REMOTE_ID_GROUPS);
};

/**
 * Perform local connection
 */
const performLocalConnect = async (address: string) => {
  isConnecting.value = true;
  connectionError.value = null;
  connectionErrorTitle.value = null;
  connectionErrorDetail.value = null;
  isRemoteConnection.value = false;
  step.value = "connecting";
  connectionStatusMessage.value = t(
    "login.connecting_to_server",
    "Connecting to server...",
  );

  try {
    if (sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY)) {
      sessionStorage.setItem(PENDING_JOIN_TYPE_STORAGE_KEY, "local");
    }
    // Emit event to let App.vue handle the actual connection
    emit("local-connect", address);

    rememberServerAddress(address);

    // Wait for the WebSocket connection to establish
    const connected = await waitForApiConnection();
    if (!connected) {
      throw new Error("Connection timeout - server not responding");
    }

    const pendingGuestAuthResult = await tryPendingGuestAuth();
    if (pendingGuestAuthResult !== "none") {
      return;
    }

    // Try to fetch auth providers (may fail if server requires auth first)
    await fetchAuthProviders();

    // Extract server name from address for display
    try {
      const url = new URL(address);
      connectedServerName.value = url.hostname;
    } catch {
      connectedServerName.value = address;
    }

    step.value = "login";
  } catch (error) {
    console.error("[Login] Local connection failed:", error);
    connectionError.value =
      error instanceof Error
        ? error.message
        : t("login.error_unknown", "Unknown error occurred");
    step.value = "error";
  } finally {
    isConnecting.value = false;
  }
};

/**
 * Connect to local server (from UI)
 */
const connectToLocal = async () => {
  // If hosted with API, connect to current host
  if (isHostedWithAPI.value) {
    const address =
      window.location.origin + window.location.pathname.replace(/\/$/, "");
    await performLocalConnect(address);
    return;
  }

  // Otherwise use the server address input
  if (!serverAddress.value.trim()) return;
  await performLocalConnect(serverAddress.value.trim());
};

/**
 * Connect to remote server
 */
const connectToRemote = async () => {
  if (!remoteIdComplete.value) return;

  isConnecting.value = true;
  connectionError.value = null;
  connectionErrorTitle.value = null;
  connectionErrorDetail.value = null;
  isRemoteConnection.value = true;
  step.value = "connecting";
  connectionStatusMessage.value = t(
    "login.connecting_to_signaling",
    "Connecting to signaling server...",
  );

  try {
    const cleanRemoteId = remoteId.value.trim().toUpperCase();
    if (sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY)) {
      sessionStorage.setItem(PENDING_JOIN_TYPE_STORAGE_KEY, "remote");
    }
    connectionStatusMessage.value = t(
      "login.finding_server",
      "Finding your server...",
    );

    const transport = await connectRemote(cleanRemoteId);
    if (!transport) return;

    connectionStatusMessage.value = t(
      "login.establishing_secure",
      "Establishing secure connection...",
    );

    rememberRemoteId(cleanRemoteId);

    // Connection established, emit connected event
    emit("connected", transport);

    // Wait for API to be ready
    if (!(await waitForApiConnection())) {
      throw new Error("Failed to establish API connection");
    }

    if (sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY)) {
      connectionStatusMessage.value = t(
        "login.joining_party",
        "Joining party...",
      );
    }
    const pendingGuestAuthResult = await tryPendingGuestAuth();
    if (pendingGuestAuthResult !== "none") {
      if (pendingGuestAuthResult === "authenticated") {
        return; // Success - App.vue will handle redirect
      }
      if (pendingGuestAuthResult === "failed") return;
    }

    // Fetch available auth providers
    await fetchAuthProviders();

    connectedServerName.value = `Remote: ${cleanRemoteId}`;
    step.value = "login";
  } catch (error) {
    console.error("[Login] Remote connection failed:", error);
    connectionError.value =
      error instanceof Error
        ? error.message
        : t("login.error_unknown", "Unknown error occurred");
    step.value = "error";
  } finally {
    isConnecting.value = false;
  }
};

const fetchAuthProviders = async () => {
  try {
    // First, check if server info has auth provider hints
    const serverInfo = api.serverInfo.value;
    if (
      serverInfo &&
      "auth_providers" in serverInfo &&
      (serverInfo as ServerInfoMessage & { auth_providers?: AuthProvider[] })
        .auth_providers
    ) {
      authProviders.value = (
        serverInfo as ServerInfoMessage & { auth_providers: AuthProvider[] }
      ).auth_providers;
      console.debug(
        "[Login] Auth providers from serverInfo:",
        authProviders.value,
      );
      return;
    }

    // Try to fetch auth providers (may require auth on some servers)
    const providers = await api.sendCommand<AuthProvider[]>("auth/providers");
    authProviders.value = providers || [];
  } catch {
    // Auth providers fetch failed - this is expected if server requires auth first
    authProviders.value = [];
  }
};

function getPendingGuestConnectionIdentity() {
  const type = sessionStorage.getItem(PENDING_JOIN_TYPE_STORAGE_KEY);
  if (type === "remote") {
    return createRemoteConnectionIdentity(
      sessionStorage.getItem(GUEST_REMOTE_ID_STORAGE_KEY),
    );
  }
  if (type === "local") {
    return createLocalConnectionIdentity(
      sessionStorage.getItem(GUEST_SERVER_ADDRESS_STORAGE_KEY),
    );
  }
  return undefined;
}

const login = async () => {
  if (!username.value.trim() || !password.value.trim()) return;

  isAuthenticating.value = true;
  loginError.value = null;

  emit("authenticated", {
    username: username.value.trim(),
    password: password.value,
  });
};

/**
 * Handle authentication error from App.vue
 * This is called when the actual authentication fails in App.vue
 */
const handleAuthenticationError = (error: unknown) => {
  console.error("[Login] Authentication failed:", error);

  // Extract error message from different error types
  let errorMessage: string;
  if (error instanceof Error) {
    errorMessage = error.message;
  } else if (typeof error === "string") {
    errorMessage = error;
  } else if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as Record<string, unknown>).message === "string"
  ) {
    errorMessage = (error as Record<string, string>).message;
  } else if (
    error &&
    typeof error === "object" &&
    "details" in error &&
    typeof (error as Record<string, unknown>).details === "string"
  ) {
    errorMessage = (error as Record<string, string>).details;
  } else {
    errorMessage = t(
      "login.error_login_failed",
      "Login failed. Please check your credentials.",
    );
  }

  loginError.value = errorMessage;
  isAuthenticating.value = false;
};

/** Take the reason a connection failed from App.vue, which makes it. */
const handleConnectionError = (error: unknown) => {
  pendingConnection?.reject(error);
};

// Expose the methods so App.vue can call them
defineExpose({
  handleAuthenticationError,
  handleConnectionError,
});

const loginWithHomeAssistant = async () => {
  isAuthenticating.value = true;
  loginError.value = null;

  try {
    const remoteId = canReturnToRemoteApp.value
      ? remoteConnectionManager.currentRemoteId.value
      : null;
    const verifier = remoteId ? createCodeVerifier() : undefined;
    const response = await api.startAuthorization(
      "homeassistant",
      window.location.href,
      verifier && (await createCodeChallenge(verifier)),
    );

    const authorizationUrl = response.authorization_url;
    if (!isWebUrl(authorizationUrl)) {
      throw new Error(response.error || "Invalid response from server");
    }
    if (remoteId && verifier && response.state) {
      savePendingExternalLogin(response.state, {
        verifier,
        remoteId,
        returnPath: getExternalLoginReturnPath(),
        createdAt: Date.now(),
      });
    }

    // In a Home Assistant Webpage dashboard, make its sign-in page read
    // its own URL rather than the dashboard's.
    claimHomeAssistantMainWindow();
    window.location.replace(authorizationUrl);
  } catch (error) {
    console.error("[Login] Failed to start Home Assistant OAuth:", error);
    loginError.value =
      error instanceof Error
        ? error.message
        : t(
            "login.error_oauth_failed",
            "Failed to start Home Assistant authentication.",
          );
    isAuthenticating.value = false;
  }
};

/**
 * Complete a sign-in that its identity provider returned to this app with.
 *
 * Connects to the server the sign-in was started on, unless already connected
 * to it, and signs in; a failed sign-in shows the login form with the reason.
 *
 * :param result: The returned sign-in.
 */
const completeExternalLogin = async (result: ExternalLoginResult) => {
  const { remoteId } = result.pending;
  setRemoteIdFromString(remoteId);
  isRemoteConnection.value = true;
  connectedServerName.value = `Remote: ${remoteId}`;
  isAuthenticating.value = true;
  loginError.value = null;

  try {
    if (
      !api.serverInfo.value ||
      remoteConnectionManager.currentRemoteId.value !== remoteId
    ) {
      // a tab still on another server lets go of it first, like goBack
      remoteConnectionManager.disconnect();
      api.disconnect();
      step.value = "connecting";
      connectionStatusMessage.value = t(
        "login.connecting_remote",
        "Connecting to remote server...",
      );
      const transport = await connectRemote(remoteId);
      if (!transport) {
        isAuthenticating.value = false;
        return;
      }
      emit("connected", transport);
      if (!(await waitForApiConnection())) {
        throw new Error("Failed to establish API connection");
      }
    }
  } catch (error) {
    console.error("[Login] Remote connection failed:", error);
    connectionError.value =
      error instanceof Error
        ? error.message
        : t("login.error_unknown", "Unknown error occurred");
    step.value = "error";
    isAuthenticating.value = false;
    return;
  }

  try {
    if ("error" in result) throw new Error(result.error);
    connectionStatusMessage.value = t(
      "login.authenticating",
      "Authenticating...",
    );
    const exchange = await api.exchangeAuthCode(
      result.state,
      result.code,
      result.pending.verifier,
    );
    if (!exchange.success || !exchange.access_token) {
      throw new Error(exchange.error || "Invalid response from server");
    }
    const { user } = await api.authenticateWithToken(exchange.access_token);
    emit("authenticated", { token: exchange.access_token, user });
  } catch (error) {
    handleAuthenticationError(error);
    await fetchAuthProviders();
    step.value = "login";
  }
};

const goBack = () => {
  remoteConnectionManager.disconnect();
  api.disconnect();
  step.value = "select-mode";
  loginError.value = null;
  username.value = "";
  password.value = "";
  authProviders.value = [];
  connectedServerName.value = null;
  isRemoteConnection.value = false;
};

const cancelConnection = () => {
  pendingConnection?.resolve(false);
  remoteConnectionManager.disconnect();
  api.disconnect();
  isConnecting.value = false;
  step.value = "select-mode";
};

const retry = () => {
  connectionError.value = null;
  connectionErrorTitle.value = null;
  connectionErrorDetail.value = null;
  connectionErrorReasons.value = [];
  remoteConnectionManager.disconnect();
  api.disconnect();
  step.value = "select-mode";
};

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

// Watch for connection state changes from App.vue
watch(
  () => api.state.value,
  (connectionState, previousState) => {
    // An ended guest session is terminal until the guest rejoins or leaves:
    // connection churn must not replace the explanation with a sign-in form.
    if (step.value === "guest-ended") return;

    if (connectionState === ConnectionState.RECONNECTING) {
      step.value = "reconnecting";
    } else if (connectionState === ConnectionState.AUTHENTICATING) {
      // Show connecting state during authentication
      step.value = "connecting";
    } else if (connectionState === ConnectionState.AUTH_REQUIRED) {
      // A guest whose session the server dropped has no credentials to offer;
      // App.vue records what ended so this can say so instead.
      if (restoreGuestSessionEnded()) return;
      // In Ingress mode, we should never show the login form
      // The authentication is automatic via HA proxy headers
      if (!isIngressMode.value) {
        // Auth is required - show select-mode to let user login
        // BUT: don't kick back to select-mode if we're in the login flow
        // (this happens when login fails - handleAuthenticationError will show the error)
        // Check for both 'login' and 'connecting' steps since AUTHENTICATING changes step to 'connecting'
        if (step.value !== "login" && step.value !== "connecting") {
          step.value = "select-mode";
        } else {
          // Go back to login step to show the error
          step.value = "login";
        }
      } else {
        // In Ingress mode, stay on reconnecting screen
        // App.vue will handle the re-authentication
        step.value = "reconnecting";
      }
    } else if (
      (connectionState === ConnectionState.CONNECTED ||
        connectionState === ConnectionState.AUTHENTICATED) &&
      step.value === "auto-connect" &&
      previousState === undefined
    ) {
      // Mounted into a reconnect already in flight: show what a mount at RECONNECTING would.
      step.value = "reconnecting";
    } else if (
      connectionState === ConnectionState.FAILED ||
      connectionState === ConnectionState.DISCONNECTED
    ) {
      // Connection failed or disconnected
      if (
        step.value === "reconnecting" &&
        api.state.value !== ConnectionState.AUTHENTICATED
      ) {
        // In Ingress mode, don't show select-mode on reconnect failure
        if (!isIngressMode.value) {
          // Show select-mode if we were reconnecting and auth failed
          step.value = "select-mode";
        }
      }
    }
  },
  { immediate: true },
);

// A sign-in that finished in another tab is handed to this one
const stopExternalLoginListener = listenForExternalLogin(
  (result) => void completeExternalLogin(result),
);
onUnmounted(stopExternalLoginListener);

// Start auto-connect on mount; any other mount-time state is a reconnect
// already under way (its own transport is live), handled above instead.
onMounted(() => {
  // Delay showing login UI to prevent flash during auto-authentication
  setTimeout(() => {
    showLoginUI.value = true;
  }, 300);

  if (
    api.state.value === ConnectionState.DISCONNECTED ||
    api.state.value === ConnectionState.FAILED
  ) {
    autoConnect();
  }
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

.oauth-btn {
  border-color: var(--border) !important;
}

.oauth-btn:hover {
  border-color: var(--primary) !important;
  background: var(--input-focus-bg) !important;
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
