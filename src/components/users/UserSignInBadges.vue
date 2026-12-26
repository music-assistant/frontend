<template>
  <div v-if="hasBadges" class="mt-2 flex flex-wrap gap-2">
    <Badge v-if="signsInWithPassword" variant="secondary">
      {{ $t("auth.password") }}
    </Badge>
    <Badge
      v-for="method in methods"
      :key="method.provider_id"
      variant="secondary"
      class="max-w-full"
    >
      <span class="truncate">{{ method.name }}</span>
    </Badge>
    <Badge
      v-if="notSignedInYet"
      variant="outline"
      class="text-muted-foreground"
    >
      {{ $t("auth.not_signed_in_yet") }}
    </Badge>
  </div>
</template>

<script setup lang="ts">
import { Badge } from "@/components/ui/badge";
import {
  awaitsFirstSignIn,
  linkedMethods,
  PASSWORD_LOGIN_METHOD,
} from "@/helpers/sign_in_methods";
import type { AuthProvider, User } from "@/plugins/api/interfaces";
import { computed } from "vue";

/** What a user signs in with, one badge each. */
const props = defineProps<{
  user: User;
  /** The sign-in methods of the server, which name the linked sign-ins. */
  signInMethods: AuthProvider[];
}>();

const signsInWithPassword = computed(
  () => props.user.login_methods?.includes(PASSWORD_LOGIN_METHOD) ?? false,
);
const methods = computed(() => linkedMethods(props.user, props.signInMethods));
const notSignedInYet = computed(() => awaitsFirstSignIn(props.user));
const hasBadges = computed(
  () =>
    signsInWithPassword.value ||
    methods.value.length > 0 ||
    notSignedInYet.value,
);
</script>
