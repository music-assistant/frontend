import { api } from "@/plugins/api";
import type { AuthProvider } from "@/plugins/api/interfaces";
import { ref } from "vue";

/** The sign-in methods of the server, empty until they are loaded. */
export function useSignInMethods() {
  const signInMethods = ref<AuthProvider[]>([]);

  const loadSignInMethods = async () => {
    try {
      signInMethods.value = await api.getAuthProviders();
    } catch (error) {
      // the api already told the user
      console.error("Failed to load the sign-in methods:", error);
    }
  };

  return { signInMethods, loadSignInMethods };
}
