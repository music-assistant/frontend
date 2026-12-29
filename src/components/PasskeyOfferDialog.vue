<template>
  <Dialog :open="open" @update:open="decline">
    <DialogContent class="sm:max-w-md" data-testid="passkey-offer">
      <DialogHeader>
        <DialogTitle>{{ $t("auth.passkeys.offer_title") }}</DialogTitle>
        <DialogDescription>
          {{ $t("auth.passkeys.offer_description") }}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button
          variant="outline"
          data-testid="decline-passkey-offer"
          @click="decline"
        >
          {{ $t("auth.passkeys.offer_decline") }}
        </Button>
        <Button data-testid="accept-passkey-offer" @click="accept">
          {{ $t("auth.passkeys.add") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAddPasskey } from "@/composables/useAddPasskey";
import { usePasskeyOffer } from "@/composables/usePasskeyOffer";
import { store } from "@/plugins/store";
import { onBeforeUnmount, watch } from "vue";

/** The offer to add a passkey, after a sign-in with a password. */

const { open, decline } = usePasskeyOffer();
const { addPasskey } = useAddPasskey();

// the flag keeps the global shortcuts (search, play/pause) away while the offer
// is open
watch(open, (isOpen) => {
  store.dialogActive = isOpen;
});

onBeforeUnmount(() => {
  if (!open.value) return;
  open.value = false;
  store.dialogActive = false;
});

const accept = () => {
  // closed first, as a password manager shows its own prompt on the page, where
  // an open dialog keeps the clicks and the focus to itself
  open.value = false;
  void addPasskey();
};
</script>
