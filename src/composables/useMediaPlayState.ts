import api, { ConnectionState } from "@/plugins/api";
import { computed } from "vue";

/** Connection for media-card playback. */
export function useMediaPlayState() {
  const connected = computed(
    () => api.state.value === ConnectionState.INITIALIZED,
  );
  return { connected };
}
