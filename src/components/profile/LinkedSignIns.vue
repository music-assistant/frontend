<template>
  <Card data-testid="linked-sign-ins">
    <CardHeader>
      <CardTitle>{{ $t("auth.linked_sign_ins.title") }}</CardTitle>
      <CardDescription>
        {{ $t("auth.linked_sign_ins.description") }}
      </CardDescription>
    </CardHeader>
    <CardContent>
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
            <span class="text-muted-foreground">{{
              usageLabel(identity)
            }}</span>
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
    </CardContent>
    <CardFooter
      v-if="linkMethods.length || needsOtherAddress"
      class="flex-wrap gap-2"
    >
      <Button
        v-for="method in linkMethods"
        :key="method.provider_id"
        variant="outline"
        class="max-w-full"
        :loading="startedProviderId === method.provider_id"
        :disabled="startedProviderId !== null"
        data-testid="link-sign-in"
        @click="startLink(method.provider_id)"
      >
        <SignInMethodIcon
          v-if="startedProviderId !== method.provider_id"
          :provider-id="method.provider_id"
          class="size-4"
        />
        <span class="truncate">
          {{ $t("auth.linked_sign_ins.link", { name: method.name }) }}
        </span>
      </Button>
      <p
        v-if="needsOtherAddress"
        class="text-muted-foreground m-0 text-sm"
        data-testid="link-needs-other-address"
      >
        {{ $t("auth.linked_sign_ins.link_needs_direct_address") }}
      </p>
    </CardFooter>

    <AlertDialog v-model:open="showUnlinkDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ $t("auth.linked_sign_ins.unlink_title") }}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {{
              $t("auth.linked_sign_ins.unlink_confirm", {
                name: identityToUnlink ? identityLabel(identityToUnlink) : "",
              })
            }}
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
  </Card>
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
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { useLinkSignIn } from "@/composables/useLinkSignIn";
import { api } from "@/plugins/api";
import type { UserIdentity } from "@/plugins/api/interfaces";
import { Unlink } from "@lucide/vue";
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

/**
 * The accounts at identity providers and Home Assistant that the signed-in
 * user signs in with: the list, unlinking one and linking another.
 */

const { t } = useI18n();

// null until they are loaded
const identities = ref<UserIdentity[] | null>(null);
const loading = ref(true);
const showUnlinkDialog = ref(false);
const identityToUnlink = ref<UserIdentity | null>(null);

const { linkMethods, needsOtherAddress, startedProviderId, startLink } =
  useLinkSignIn(() => void loadIdentities());

const loadIdentities = async () => {
  try {
    identities.value = await api.getUserIdentities();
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
    await api.unlinkIdentity(identityToUnlink.value.identity_id);
    toast.success(t("auth.linked_sign_ins.unlinked"));
  } catch (error) {
    toast.error(
      error instanceof Error
        ? error.message
        : t("auth.linked_sign_ins.unlink_failed"),
    );
  }
  await loadIdentities();
};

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
</script>
