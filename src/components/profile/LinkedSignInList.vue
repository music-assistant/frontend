<template>
  <div>
    <ItemGroup v-if="identities?.length" class="gap-2">
      <Item
        v-for="identity in identities"
        :key="identity.identity_id"
        variant="outline"
        class="flex-nowrap"
        data-testid="linked-sign-in"
      >
        <ItemMedia class="bg-muted size-10 rounded-full">
          <SignInMethodIcon
            :provider-id="identity.provider_id"
            class="text-muted-foreground size-5"
          />
        </ItemMedia>
        <ItemContent class="min-w-0">
          <ItemTitle class="block w-full truncate">
            {{ identity.provider_name }}
          </ItemTitle>
          <span
            v-if="accountName(identity)"
            class="text-muted-foreground truncate"
          >
            {{ accountName(identity) }}
          </span>
          <span class="text-muted-foreground">{{ usageLabel(identity) }}</span>
        </ItemContent>
        <ItemActions>
          <Button
            variant="ghost"
            size="icon"
            class="text-destructive hover:text-destructive hover:bg-destructive/10"
            :aria-label="unlinkLabel(identity)"
            :title="unlinkLabel(identity)"
            data-testid="unlink-sign-in"
            @click="confirmUnlink(identity)"
          >
            <Unlink :size="16" />
          </Button>
        </ItemActions>
      </Item>
    </ItemGroup>
    <Empty v-else class="border" data-testid="no-linked-sign-ins">
      <EmptyHeader>
        <Spinner v-if="loading" class="size-6" />
        <EmptyTitle v-else>
          {{
            identities
              ? $t("auth.linked_sign_ins.none")
              : $t("auth.linked_sign_ins.load_failed")
          }}
        </EmptyTitle>
      </EmptyHeader>
    </Empty>

    <AlertDialog v-model:open="showUnlinkDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ $t("auth.linked_sign_ins.unlink_title") }}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {{ unlinkQuestion }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ $t("cancel") }}</AlertDialogCancel>
          <AlertDialogAction
            :class="buttonVariants({ variant: 'destructive' })"
            data-testid="confirm-unlink-sign-in"
            @click="unlinkIdentity"
          >
            {{ $t("auth.linked_sign_ins.unlink") }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

<script setup lang="ts">
import SignInMethodIcon from "@/components/login/SignInMethodIcon.vue";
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
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { userHasPassword } from "@/helpers/users";
import { api } from "@/plugins/api";
import type { User, UserIdentity } from "@/plugins/api/interfaces";
import { Unlink } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

/**
 * The accounts at identity providers and Home Assistant that a user signs in
 * with, each with a way to unlink it.
 */

const props = defineProps<{
  /** The user whose accounts to list; the signed-in user when left out. */
  user?: User;
}>();

const emit = defineEmits<{ unlinked: [] }>();

const { t } = useI18n();

// null until they are loaded
const identities = ref<UserIdentity[] | null>(null);
const loading = ref(true);
const showUnlinkDialog = ref(false);
const identityToUnlink = ref<UserIdentity | null>(null);

const loadIdentities = async () => {
  try {
    identities.value = await api.getUserIdentities(props.user?.user_id);
  } catch (error) {
    // the api already told the user
    console.error("Failed to load the linked sign-ins:", error);
  } finally {
    loading.value = false;
  }
};

const confirmUnlink = (identity: UserIdentity) => {
  identityToUnlink.value = identity;
  showUnlinkDialog.value = true;
};

const unlinkIdentity = async () => {
  if (!identityToUnlink.value) return;
  try {
    await api.unlinkIdentity(
      identityToUnlink.value.identity_id,
      props.user?.user_id,
    );
    toast.success(t("auth.linked_sign_ins.unlinked"));
    emit("unlinked");
  } catch (error) {
    toast.error(
      error instanceof Error
        ? error.message
        : t("auth.linked_sign_ins.unlink_failed"),
    );
  }
  await loadIdentities();
};

const unlinkQuestion = computed(() => {
  if (!identityToUnlink.value) return "";
  const name = identityLabel(identityToUnlink.value);
  if (!props.user) return t("auth.linked_sign_ins.unlink_confirm", { name });
  const isLastOfUser =
    !userHasPassword(props.user) && identities.value?.length === 1;
  return t(
    isLastOfUser
      ? "auth.linked_sign_ins.unlink_confirm_last_of_user"
      : "auth.linked_sign_ins.unlink_confirm_user",
    { name, user: props.user.display_name || props.user.username },
  );
});

const accountName = (identity: UserIdentity) =>
  identity.email || identity.display_name;

const identityLabel = (identity: UserIdentity) => {
  const account = accountName(identity);
  return account
    ? `${identity.provider_name} (${account})`
    : identity.provider_name;
};

const unlinkLabel = (identity: UserIdentity) =>
  `${t("auth.linked_sign_ins.unlink")}: ${identityLabel(identity)}`;

const formatDate = (dateStr: string) => new Date(dateStr).toLocaleString();

// the server knows no last use of a Home Assistant account, nor of one that
// only got linked
const usageLabel = (identity: UserIdentity) =>
  identity.last_login_at
    ? `${t("last_used")}: ${formatDate(identity.last_login_at)}`
    : `${t("auth.linked_sign_ins.linked_on")}: ${formatDate(identity.created_at)}`;

onMounted(() => {
  void loadIdentities();
});

defineExpose({ reload: loadIdentities });
</script>
