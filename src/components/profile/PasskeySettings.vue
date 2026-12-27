<template>
  <Card data-testid="passkeys">
    <CardHeader>
      <CardTitle>{{ $t("auth.passkeys.title") }}</CardTitle>
      <CardDescription>
        {{ $t("auth.passkeys.description") }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <ItemGroup v-if="passkeys?.length" class="gap-2">
        <Item
          v-for="passkey in passkeys"
          :key="passkey.credential_id"
          variant="outline"
          class="flex-nowrap"
          data-testid="passkey"
        >
          <ItemMedia class="bg-muted size-10 rounded-full max-md:hidden">
            <KeyRound class="text-muted-foreground size-5" />
          </ItemMedia>
          <ItemContent class="min-w-0">
            <ItemTitle class="block w-full break-words">
              {{ passkey.name }}
            </ItemTitle>
            <span class="text-muted-foreground break-words">
              {{ $t("auth.passkeys.works_on", { address: passkey.rp_id }) }}
            </span>
            <span class="text-muted-foreground">
              {{ $t("auth.passkeys.added_on") }}:
              {{ formatDate(passkey.created_at) }}
            </span>
            <span v-if="passkey.last_used_at" class="text-muted-foreground">
              {{ $t("last_used") }}: {{ formatDate(passkey.last_used_at) }}
            </span>
            <span
              v-if="!passkey.usable"
              class="text-destructive"
              data-testid="passkey-not-usable"
            >
              {{ $t("auth.passkeys.not_usable") }}
            </span>
          </ItemContent>
          <ItemActions>
            <Button
              variant="ghost"
              size="icon"
              :aria-label="actionLabel('auth.passkeys.rename', passkey)"
              :title="actionLabel('auth.passkeys.rename', passkey)"
              data-testid="rename-passkey"
              @click="askNewName(passkey)"
            >
              <Pencil :size="16" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              class="text-destructive hover:text-destructive hover:bg-destructive/10"
              :aria-label="actionLabel('remove', passkey)"
              :title="actionLabel('remove', passkey)"
              data-testid="remove-passkey"
              @click="confirmRemove(passkey)"
            >
              <Trash2 :size="16" />
            </Button>
          </ItemActions>
        </Item>
      </ItemGroup>
      <Empty v-else class="border" data-testid="no-passkeys">
        <EmptyHeader>
          <Spinner v-if="loading" class="size-6" />
          <EmptyTitle v-else-if="!passkeys">
            {{ $t("auth.passkeys.load_failed") }}
          </EmptyTitle>
          <template v-else>
            <EmptyTitle>{{ $t("auth.passkeys.none") }}</EmptyTitle>
            <EmptyDescription>
              {{ $t("auth.passkeys.none_hint") }}
            </EmptyDescription>
          </template>
        </EmptyHeader>
      </Empty>
    </CardContent>
    <CardFooter v-if="signInOptions">
      <p
        v-if="obstacleText"
        class="text-muted-foreground m-0 min-w-0 text-sm break-words"
        data-testid="passkey-obstacle"
      >
        {{ obstacleText }}
      </p>
      <Button
        v-else
        variant="outline"
        :loading="adding"
        data-testid="add-passkey"
        @click="addPasskey"
      >
        <Plus v-if="!adding" :size="16" />
        {{ $t("auth.passkeys.add") }}
      </Button>
    </CardFooter>

    <PasskeyRenameDialog
      v-model:open="showRenameDialog"
      :passkey="selectedPasskey"
      @renamed="loadPasskeys"
    />

    <AlertDialog v-model:open="showRemoveDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ $t("auth.passkeys.remove_title") }}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {{
              $t("auth.passkeys.remove_confirm", {
                name: selectedPasskey?.name,
              })
            }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ $t("cancel") }}</AlertDialogCancel>
          <AlertDialogAction
            :class="buttonVariants({ variant: 'destructive' })"
            data-testid="confirm-remove-passkey"
            @click="removePasskey"
          >
            {{ $t("remove") }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Card>
</template>

<script setup lang="ts">
import PasskeyRenameDialog from "@/components/profile/PasskeyRenameDialog.vue";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import {
  getPasskeyAddress,
  getPasskeyObstacle,
  registerPasskey,
} from "@/helpers/passkeys";
import { api, ApiCommandError } from "@/plugins/api";
import { getDeviceName } from "@/plugins/api/helpers";
import type { PasskeyInfo, SignInOptions } from "@/plugins/api/interfaces";
import { KeyRound, Pencil, Plus, Trash2 } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

/**
 * The passkeys that the signed-in user signs in with: the list, adding one on
 * this device, renaming and removing one.
 */

const { t } = useI18n();

// null until they are loaded
const passkeys = ref<PasskeyInfo[] | null>(null);
const signInOptions = ref<SignInOptions | null>(null);
const loading = ref(true);
const adding = ref(false);
const showRenameDialog = ref(false);
const showRemoveDialog = ref(false);
// the passkey that a dialog is about
const selectedPasskey = ref<PasskeyInfo | null>(null);

// why no passkey can be added here, and what to do about it
const obstacleText = computed(() => {
  const rpId = signInOptions.value?.passkey_rp_id ?? null;
  switch (getPasskeyObstacle(rpId)) {
    case "no_secure_address":
      return t("auth.passkeys.needs_secure_address");
    case "other_address":
      return t("auth.passkeys.needs_other_address", {
        address: getPasskeyAddress(rpId!),
      });
    case "unsupported_browser":
      return t("auth.passkeys.unsupported_browser");
    default:
      return null;
  }
});

const loadPasskeys = async () => {
  try {
    passkeys.value = await api.getPasskeys();
  } catch (error) {
    // the api already told the user
    console.error("Failed to load the passkeys:", error);
  } finally {
    loading.value = false;
  }
};

const loadSignInOptions = async () => {
  try {
    signInOptions.value = await api.getSignInOptions();
  } catch (error) {
    // the api already told the user
    console.error("Failed to load the sign-in options:", error);
  }
};

const addPasskey = async () => {
  adding.value = true;
  try {
    if (!(await registerPasskey(getDeviceName()))) return;
    toast.success(t("auth.passkeys.added"));
    await loadPasskeys();
  } catch (error) {
    toast.error(addFailureText(error));
  } finally {
    adding.value = false;
  }
};

const askNewName = (passkey: PasskeyInfo) => {
  selectedPasskey.value = passkey;
  showRenameDialog.value = true;
};

const confirmRemove = (passkey: PasskeyInfo) => {
  selectedPasskey.value = passkey;
  showRemoveDialog.value = true;
};

const removePasskey = async () => {
  if (!selectedPasskey.value) return;
  try {
    await api.deletePasskey(selectedPasskey.value.credential_id);
    toast.success(t("auth.passkeys.removed"));
  } catch (error) {
    toast.error(
      (error instanceof ApiCommandError && error.details) ||
        t("auth.passkeys.remove_failed"),
    );
  }
  await loadPasskeys();
};

const addFailureText = (error: unknown) => {
  if (error instanceof ApiCommandError && error.details) return error.details;
  // the browser found one of the user's passkeys on the device
  if (error instanceof DOMException && error.name === "InvalidStateError") {
    return t("auth.passkeys.already_added");
  }
  return t("auth.passkeys.add_failed");
};

const actionLabel = (action: string, passkey: PasskeyInfo) =>
  `${t(action)}: ${passkey.name}`;

const formatDate = (dateStr: string) => new Date(dateStr).toLocaleString();

onMounted(() => {
  void loadPasskeys();
  void loadSignInOptions();
});
</script>
