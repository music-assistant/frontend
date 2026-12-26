<template>
  <div v-if="hasBadges" class="mt-2 flex flex-wrap gap-2">
    <Badge v-if="signsInWithPassword" variant="secondary">
      {{ $t("auth.password") }}
    </Badge>
    <Badge
      v-for="(name, index) in methodNames"
      :key="index"
      variant="secondary"
      class="max-w-full"
    >
      <span class="truncate">{{ name }}</span>
    </Badge>
    <Badge
      v-if="hasNoLinkedSignIn"
      variant="outline"
      class="text-muted-foreground"
    >
      {{ $t("auth.no_linked_sign_in") }}
    </Badge>
  </div>
</template>

<script setup lang="ts">
import { Badge } from "@/components/ui/badge";
import {
  linkedMethodNames,
  onlyFoundByEmail,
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
const methodNames = computed(() =>
  linkedMethodNames(props.user, props.signInMethods),
);
const hasNoLinkedSignIn = computed(() => onlyFoundByEmail(props.user));
const hasBadges = computed(
  () =>
    signsInWithPassword.value ||
    methodNames.value.length > 0 ||
    hasNoLinkedSignIn.value,
);
</script>
