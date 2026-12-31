<template>
  <!-- Remote-only mode -->
  <div v-if="remoteOnly" class="mb-4 text-center">
    <Cloud
      class="mx-auto mb-2 block size-12 fill-current text-primary"
      aria-hidden="true"
    />
    <p class="text-sm text-muted-foreground">
      {{
        $t(
          "login.remote_only_info",
          "Connect to your Music Assistant server remotely",
        )
      }}
    </p>
  </div>

  <!-- Local Server Input (only for development with vite dev server) -->
  <div v-if="showServerAddress" class="mb-4">
    <LoginTextField
      v-model="serverAddress"
      :label="$t('login.server_address', 'Server Address')"
      :placeholder="
        $t('login.server_address_placeholder', 'http://192.168.1.100:8095')
      "
      :error="connectionError"
      :disabled="connecting"
      autocapitalize="none"
      autocorrect="off"
      spellcheck="false"
      @keyup.enter="emit('connect')"
    />
    <p class="mt-2 text-xs/5 text-muted-foreground">
      {{
        $t(
          "login.server_address_hint",
          "Enter the full URL of your Music Assistant server",
        )
      }}
    </p>
  </div>

  <!-- Remote ID Input (for remote-only mode) -->
  <div v-if="remoteOnly" class="mb-4">
    <div class="mb-2 flex items-center justify-between">
      <Label>{{ $t("login.remote_id", "Remote ID") }}</Label>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        class="text-primary hover:text-primary"
        :disabled="connecting"
        @click="emit('scanQr')"
      >
        <ScanQrCode />
        {{ $t("login.scan_qr", "Scan QR") }}
      </Button>
    </div>
    <SegmentedCodeInput
      v-model="remoteIdParts"
      :layout="REMOTE_ID_LAYOUT"
      :disabled="connecting"
      :aria-label="$t('login.remote_id', 'Remote ID')"
      @submit="emit('connect')"
    />
    <p v-if="connectionError" class="mt-2 text-xs/5 text-destructive">
      {{ connectionError }}
    </p>
    <p class="mt-2 text-xs/5 text-muted-foreground">
      {{
        $t(
          "login.remote_id_hint",
          'Find this in your server settings under "Remote Access"',
        )
      }}
    </p>
  </div>

  <!-- Connect Button -->
  <Button
    type="button"
    class="mb-4 h-13 w-full rounded-lg text-lg tracking-[0.0892857143em] max-[500px]:text-[0.9375rem]"
    :loading="connecting"
    :disabled="incomplete"
    @click="emit('connect')"
  >
    {{ $t("login.connect", "Connect") }}
  </Button>
</template>

<script setup lang="ts">
import LoginTextField from "@/components/login/LoginTextField.vue";
import SegmentedCodeInput from "@/components/SegmentedCodeInput.vue";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { REMOTE_ID_GROUPS } from "@/helpers/segmented_code";
import { Cloud, ScanQrCode } from "@lucide/vue";
import { computed } from "vue";

const REMOTE_ID_LAYOUT = REMOTE_ID_GROUPS.map((length) => ({ length }));

const serverAddress = defineModel<string>("serverAddress", { required: true });
/** The remote ID, one entry per code box. */
const remoteIdParts = defineModel<string[]>("remoteIdParts", {
  required: true,
});

const props = defineProps<{
  /** Asks for a remote ID; a server can't be reached by its address here. */
  remoteOnly: boolean;
  showServerAddress: boolean;
  remoteIdComplete: boolean;
  connecting: boolean;
  connectionError: string | null;
}>();

const emit = defineEmits<{ connect: []; scanQr: [] }>();

const incomplete = computed(
  () =>
    (props.remoteOnly && !props.remoteIdComplete) ||
    (props.showServerAddress && !serverAddress.value.trim()),
);
</script>
