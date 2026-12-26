import { isHomeAssistantIngressSession } from "@/helpers/ingress";
import { api } from "@/plugins/api";
import { computed, ref } from "vue";

export type HostingContext = ReturnType<typeof useHostingContext>;

/** Where this page is served from, which decides how it can reach a server. */
export function useHostingContext() {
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

  return {
    isRemoteOnlyMode,
    isIngressMode,
    isHostedWithAPI,
    showServerAddressInput,
    checkIfHostedWithAPI,
  };
}
