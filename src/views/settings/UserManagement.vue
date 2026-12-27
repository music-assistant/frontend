<template>
  <div class="flex flex-col gap-6 p-6 max-md:gap-5 max-md:px-3 max-md:py-4">
    <SettingsPageHeader page="users" />
    <Tabs v-model="activeTab" class="gap-6">
      <TabsList>
        <TabsTrigger
          value="users"
          class="data-[state=inactive]:border-transparent data-[state=inactive]:bg-transparent data-[state=inactive]:shadow-none"
        >
          {{ $t("auth.users") }}
        </TabsTrigger>
        <TabsTrigger
          value="roles"
          class="data-[state=inactive]:border-transparent data-[state=inactive]:bg-transparent data-[state=inactive]:shadow-none"
        >
          {{ $t("auth.roles") }}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="users" class="space-y-6">
        <div class="flex items-center justify-between gap-4 flex-wrap">
          <div class="relative flex-1 min-w-[200px] max-w-[400px]">
            <Input
              v-model="searchQuery"
              :placeholder="$t('search')"
              class="w-full"
            >
              <template #prepend>
                <Search :size="16" class="text-muted-foreground" />
              </template>
            </Input>
          </div>
          <Button v-if="canManageUsers" @click="showCreateDialog = true">
            <Plus :size="16" />
            {{ $t("auth.create_user") }}
          </Button>
        </div>

        <div
          v-if="filteredUsers.length === 0"
          class="flex flex-col items-center justify-center py-16 text-center"
        >
          <p class="text-muted-foreground">{{ $t("no_content") }}</p>
        </div>

        <div
          v-else
          class="grid grid-cols-1 md:grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4"
        >
          <Card
            v-for="user in filteredUsers"
            :key="user.user_id"
            :class="{
              'cursor-pointer hover:bg-accent/50 transition-colors':
                canManageUsers,
            }"
            @click="canManageUsers && editUser(user)"
          >
            <CardContent class="px-4 py-0">
              <div class="flex items-center gap-4">
                <Avatar class="size-12 shrink-0">
                  <AvatarImage v-if="user.avatar_url" :src="user.avatar_url" />
                  <AvatarFallback class="bg-muted">
                    <UserIcon :size="24" class="text-foreground" />
                  </AvatarFallback>
                </Avatar>
                <div class="flex-1 min-w-0">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex-1 min-w-0">
                      <h3 class="font-semibold text-sm truncate">
                        {{ user.display_name || user.username }}
                      </h3>
                      <p class="text-xs text-muted-foreground truncate">
                        {{ user.username }} •
                        {{ roleDisplayName(user.role, store.roles) }}
                      </p>
                      <p
                        v-if="user.email"
                        class="text-xs text-muted-foreground truncate"
                      >
                        {{ user.email }}
                      </p>
                    </div>
                    <DropdownMenu v-if="canManageUsers">
                      <DropdownMenuTrigger as-child>
                        <Button
                          variant="ghost"
                          size="icon"
                          class="size-8 shrink-0"
                          :aria-label="`${$t('more_options')}: ${user.display_name || user.username}`"
                          :title="`${$t('more_options')}: ${user.display_name || user.username}`"
                          @click.stop
                        >
                          <MoreVertical :size="16" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem @click.stop="editUser(user)">
                          <Pencil :size="16" />
                          {{ $t("auth.edit_user") }}
                        </DropdownMenuItem>
                        <DropdownMenuItem @click.stop="manageTokens(user)">
                          <Key :size="16" />
                          {{ $t("auth.manage_tokens") }}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          v-if="!isCurrentUser(user) && !isSystemUser(user)"
                          @click.stop="
                            user.enabled
                              ? confirmDisableUser(user)
                              : enableUser(user)
                          "
                        >
                          <component
                            :is="user.enabled ? MonitorOff : Monitor"
                            :size="16"
                          />
                          {{
                            user.enabled
                              ? $t("auth.disable_user")
                              : $t("auth.enable_user")
                          }}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator
                          v-if="!isCurrentUser(user) && !isSystemUser(user)"
                        />
                        <DropdownMenuItem
                          v-if="!isCurrentUser(user) && !isSystemUser(user)"
                          class="text-destructive focus:text-destructive"
                          @click.stop="confirmDeleteUser(user)"
                        >
                          <Trash2 :size="16" />
                          {{ $t("auth.delete_user") }}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div
                    v-if="!user.enabled || isSystemUser(user)"
                    class="flex flex-wrap gap-2 mt-2"
                  >
                    <Badge v-if="!user.enabled" variant="destructive">
                      {{ $t("auth.disabled") }}
                    </Badge>
                    <Badge v-if="isSystemUser(user)">
                      {{ $t("auth.system_user") }}
                    </Badge>
                  </div>
                  <UserSignInBadges
                    :user="user"
                    :sign-in-methods="signInMethods"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <SettingsPageForm page="users" embedded />
      </TabsContent>
      <TabsContent value="roles">
        <RoleManagement :users="users" />
      </TabsContent>
    </Tabs>

    <CreateUserDialog v-model="showCreateDialog" @created="loadUsers" />
    <EditUserDialog
      v-model="showEditDialog"
      :user="userToModify"
      @updated="loadUsers"
    />
    <DisableUserDialog
      v-model="showDisableDialog"
      :user="userToModify"
      @disabled="loadUsers"
    />
    <DeleteUserDialog
      v-model="showDeleteDialog"
      :user="userToModify"
      @deleted="loadUsers"
    />
    <ManageTokensDialog
      v-model="showTokensDialog"
      :user="userToModify"
      :tokens="userTokens"
      @revoke="confirmRevokeToken"
      @token-created="handleTokenCreated"
    />
    <RevokeTokenDialog
      v-model="showRevokeTokenDialog"
      :token="tokenToRevoke"
      @revoked="handleTokenRevoked"
    />
  </div>
</template>

<script setup lang="ts">
import {
  Key,
  Monitor,
  MonitorOff,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  User as UserIcon,
} from "@lucide/vue";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { toast } from "vue-sonner";

import SettingsPageForm from "@/components/settings/SettingsPageForm.vue";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CreateUserDialog from "@/components/users/CreateUserDialog.vue";
import DeleteUserDialog from "@/components/users/DeleteUserDialog.vue";
import DisableUserDialog from "@/components/users/DisableUserDialog.vue";
import EditUserDialog from "@/components/users/EditUserDialog.vue";
import ManageTokensDialog from "@/components/users/ManageTokensDialog.vue";
import RevokeTokenDialog from "@/components/users/RevokeTokenDialog.vue";
import RoleManagement from "@/components/users/RoleManagement.vue";
import UserSignInBadges from "@/components/users/UserSignInBadges.vue";
import { loadRoles } from "@/composables/roles";
import { useSignInMethods } from "@/composables/useSignInMethods";
import { roleDisplayName } from "@/helpers/roles";
import { isSystemUser } from "@/helpers/users";
import { api } from "@/plugins/api";
import { Scope, type AuthToken, type User } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { store } from "@/plugins/store";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const users = ref<User[]>([]);
const { signInMethods, loadSignInMethods } = useSignInMethods();
const searchQuery = ref("");
const activeTab = ref("users");
const showCreateDialog = ref(false);
const showEditDialog = ref(false);
const showDisableDialog = ref(false);
const showDeleteDialog = ref(false);
const showTokensDialog = ref(false);
const showRevokeTokenDialog = ref(false);
const userToModify = ref<User | null>(null);
const userTokens = ref<AuthToken[]>([]);
const tokenToRevoke = ref<AuthToken | null>(null);
const lastOpenedQueryUserId = ref<string | null>(null);
// reading the users takes users.read, changing them users.manage
const canManageUsers = computed(() => authManager.hasScope(Scope.USERS_MANAGE));

const filteredUsers = computed(() => {
  if (!searchQuery.value) {
    return users.value;
  }
  const query = searchQuery.value.toLowerCase();
  return users.value.filter((user) => {
    const displayName = (user.display_name || user.username).toLowerCase();
    const username = user.username.toLowerCase();
    return (
      displayName.includes(query) ||
      username.includes(query) ||
      !!user.email?.toLowerCase().includes(query)
    );
  });
});

const isCurrentUser = (user: User | null): boolean => {
  if (!user || !store.currentUser) return false;
  return user.user_id === store.currentUser.user_id;
};

const loadUsers = async () => {
  try {
    users.value = await api.getAllUsers();
  } catch (error) {
    toast.error(t("auth.users_load_failed"));
  }
};

const openUserFromRouteQuery = async () => {
  const queryUserId =
    typeof route.query.user_id === "string" ? route.query.user_id : null;
  if (!queryUserId) {
    lastOpenedQueryUserId.value = null;
    return;
  }
  if (queryUserId === lastOpenedQueryUserId.value) {
    return;
  }
  const user = users.value.find((item) => item.user_id === queryUserId);
  if (!user) {
    return;
  }
  if (canManageUsers.value) editUser(user);
  lastOpenedQueryUserId.value = queryUserId;
  await router.replace({ name: "usersettings", query: {} });
};

const editUser = (user: User) => {
  userToModify.value = user;
  showEditDialog.value = true;
};

const confirmDisableUser = (user: User) => {
  userToModify.value = user;
  showDisableDialog.value = true;
};

const confirmDeleteUser = (user: User) => {
  userToModify.value = user;
  showDeleteDialog.value = true;
};

const manageTokens = async (user: User) => {
  userToModify.value = user;
  await loadUserTokens(user.user_id);
  showTokensDialog.value = true;
};

const loadUserTokens = async (userId: string) => {
  try {
    userTokens.value = await api.getUserTokens(userId);
  } catch (error) {
    toast.error(t("auth.tokens_load_failed"));
  }
};

const handleTokenCreated = async () => {
  if (userToModify.value) {
    await loadUserTokens(userToModify.value.user_id);
  }
};

const confirmRevokeToken = (token: AuthToken) => {
  tokenToRevoke.value = token;
  showRevokeTokenDialog.value = true;
};

const handleTokenRevoked = async () => {
  if (userToModify.value) {
    await loadUserTokens(userToModify.value.user_id);
  }
  tokenToRevoke.value = null;
};

const enableUser = async (user: User) => {
  try {
    const success = await api.enableUser(user.user_id);
    if (success) {
      await loadUsers();
      toast.success(t("auth.user_enabled"));
    } else {
      toast.error(t("auth.user_enable_failed"));
    }
  } catch (error) {
    toast.error(t("auth.user_enable_failed"));
  }
};

onMounted(() => {
  void loadUsers();
  void loadSignInMethods();
  // a role created elsewhere since the app started needs its name here and a place in
  // the pickers; the list loaded at startup stays when this fails
  void loadRoles({ suppressGlobalError: true }).catch((error) =>
    console.debug("Failed to refresh the roles:", error),
  );
});

watch(
  () => [route.query.user_id, users.value.length] as const,
  () => {
    void openUserFromRouteQuery();
  },
  { immediate: true },
);
</script>
