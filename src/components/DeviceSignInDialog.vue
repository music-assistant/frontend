<template>
  <Dialog :open="open" @update:open="setOpen">
    <DialogContent class="sm:max-w-md" data-testid="device-sign-in">
      <template v-if="request">
        <DialogHeader>
          <DialogTitle class="pr-6 leading-snug break-words">
            {{
              $t("auth.device_sign_in.confirm_title", {
                device: request.device_name,
              })
            }}
          </DialogTitle>
          <DialogDescription class="break-words">
            {{
              $t("auth.device_sign_in.confirm_description", { user: userName })
            }}
          </DialogDescription>
        </DialogHeader>
        <div class="flex min-w-0 flex-col gap-3">
          <p
            class="bg-muted m-0 rounded-lg py-4 text-center font-mono text-3xl font-semibold tracking-wider"
            data-testid="device-code"
          >
            {{ formatDeviceCode(request.user_code) }}
          </p>
          <p class="m-0 text-center text-sm sm:text-left">
            {{ $t("auth.device_sign_in.confirm_code") }}
          </p>
          <FieldError v-if="error" data-testid="device-sign-in-error">
            {{ error }}
          </FieldError>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            :disabled="busy"
            data-testid="deny-device"
            @click="deny"
          >
            {{ $t("auth.device_sign_in.deny") }}
          </Button>
          <Button :disabled="busy" data-testid="allow-device" @click="allow">
            {{ $t("auth.device_sign_in.allow") }}
          </Button>
        </DialogFooter>
      </template>

      <template v-else>
        <DialogHeader>
          <DialogTitle>{{ $t("auth.device_sign_in.title") }}</DialogTitle>
          <DialogDescription>
            {{ $t("auth.device_sign_in.code_description") }}
          </DialogDescription>
        </DialogHeader>
        <form
          id="form-device-code"
          class="flex min-w-0 flex-col gap-3"
          @submit.prevent="lookUp"
        >
          <SegmentedCodeInput
            v-model="codeParts"
            :layout="CODE_LAYOUT"
            :disabled="busy"
            :aria-label="$t('auth.device_sign_in.code')"
            cell-class="text-xl max-[500px]:text-lg"
          />
          <FieldError v-if="error" data-testid="device-sign-in-error">
            {{ error }}
          </FieldError>
        </form>
        <DialogFooter>
          <Button
            type="submit"
            form="form-device-code"
            :disabled="!codeComplete"
            :loading="busy"
            data-testid="look-up-device"
          >
            {{ $t("auth.device_sign_in.continue") }}
          </Button>
        </DialogFooter>
      </template>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import SegmentedCodeInput, {
  type SegmentedCodeCell,
} from "@/components/SegmentedCodeInput.vue";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { useDeviceSignIn } from "@/composables/useDeviceSignIn";
import { DEVICE_CODE_GROUPS, formatDeviceCode } from "@/helpers/device_sign_in";
import { userDisplayName } from "@/helpers/provider_access";
import { store } from "@/plugins/store";
import { computed, onBeforeUnmount, watch } from "vue";

/**
 * Signs in a device that shows a code, such as a TV, as the signed-in user: asks
 * for the code, shows which device it is of and lets the user decide.
 */

const CODE_LAYOUT: SegmentedCodeCell[] = [
  { length: DEVICE_CODE_GROUPS[0] },
  "-",
  { length: DEVICE_CODE_GROUPS[1] },
];

const {
  open,
  codeParts,
  codeComplete,
  request,
  error,
  busy,
  lookUp,
  allow,
  deny,
} = useDeviceSignIn();

const userName = computed(() =>
  store.currentUser ? userDisplayName(store.currentUser) : "",
);

// the flag keeps the global shortcuts (search, play/pause) away while the dialog
// is open; a link can have opened it before the layout is there
if (open.value) store.dialogActive = true;
watch(open, (isOpen) => {
  store.dialogActive = isOpen;
});

onBeforeUnmount(() => {
  if (!open.value) return;
  open.value = false;
  store.dialogActive = false;
});

function setOpen(value: boolean): void {
  // the answer of the server is shown here, so it is waited for
  if (!busy.value) open.value = value;
}
</script>
