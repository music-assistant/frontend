<template>
  <LoginStatus
    :title="$t('login.new_server_title', 'New server on this device')"
  >
    <template #icon>
      <Server class="size-16 stroke-[1.5] text-primary" aria-hidden="true" />
    </template>
    <p class="text-sm text-muted-foreground">
      {{
        $t(
          "login.new_server_message",
          "You have not signed in to this Music Assistant server on this device before. Continue only if this is the server you expect.",
        )
      }}
    </p>
    <div class="my-4 rounded-lg border px-3 py-3">
      <p v-if="serverName" class="mb-1 line-clamp-2 font-medium break-words">
        {{ serverName }}
      </p>
      <p class="text-xs text-muted-foreground">
        {{ $t("login.remote_id", "Remote ID") }}
      </p>
      <p class="font-mono text-sm break-all" data-testid="new-server-remote-id">
        {{ formatRemoteId(remoteId) }}
      </p>
    </div>
    <p class="text-sm text-muted-foreground">
      {{
        $t(
          "login.new_server_hint",
          "The Remote ID of your own server is shown in its settings, under Remote Access.",
        )
      }}
    </p>
  </LoginStatus>
  <Button
    type="button"
    class="w-full rounded-lg tracking-[0.0892857143em] uppercase"
    @click="emit('continue')"
  >
    {{ $t("login.continue_to_sign_in", "Continue to sign in") }}
  </Button>
  <Button
    type="button"
    variant="ghost"
    class="mt-2 w-full tracking-[0.0892857143em] uppercase"
    @click="emit('back')"
  >
    {{ $t("login.different_server", "Use different server") }}
  </Button>
</template>

<script setup lang="ts">
import LoginStatus from "@/components/login/LoginStatus.vue";
import { Button } from "@/components/ui/button";
import { formatRemoteId } from "@/helpers/segmented_code";
import { Server } from "@lucide/vue";

defineProps<{
  /** The name the server gives itself, if any. */
  serverName: string | null;
  /** The remote ID the app is connected to. */
  remoteId: string;
}>();

const emit = defineEmits<{ continue: []; back: [] }>();
</script>
