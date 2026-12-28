<template>
  <Card data-testid="linked-sign-ins">
    <CardHeader>
      <CardTitle>{{ $t("auth.linked_sign_ins.title") }}</CardTitle>
      <CardDescription>
        {{
          userHasPassword(store.currentUser)
            ? $t("auth.linked_sign_ins.description")
            : $t("auth.linked_sign_ins.description_no_password")
        }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <LinkedSignInList ref="list" />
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
  </Card>
</template>

<script setup lang="ts">
import SignInMethodIcon from "@/components/login/SignInMethodIcon.vue";
import LinkedSignInList from "@/components/profile/LinkedSignInList.vue";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useLinkSignIn } from "@/composables/useLinkSignIn";
import { userHasPassword } from "@/helpers/users";
import { store } from "@/plugins/store";
import { useTemplateRef } from "vue";

/**
 * The accounts at identity providers and Home Assistant that the signed-in
 * user signs in with: the list, unlinking one and linking another.
 */

const list = useTemplateRef("list");

const { linkMethods, needsOtherAddress, startedProviderId, startLink } =
  useLinkSignIn(() => void list.value?.reload());
</script>
