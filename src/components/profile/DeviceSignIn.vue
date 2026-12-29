<template>
  <Card data-testid="device-sign-in-card">
    <CardHeader>
      <CardTitle>{{ $t("auth.device_sign_in.title") }}</CardTitle>
      <CardDescription>
        {{ $t("auth.device_sign_in.description") }}
      </CardDescription>
    </CardHeader>
    <CardFooter>
      <Button
        variant="outline"
        data-testid="open-device-sign-in"
        @click="openDeviceSignIn()"
      >
        <Tv :size="16" />
        {{ $t("auth.device_sign_in.enter_code") }}
      </Button>
    </CardFooter>
  </Card>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { openDeviceSignIn } from "@/composables/useDeviceSignIn";
import { Tv } from "@lucide/vue";

/** Opens the dialog in which the user signs in a device that shows a code. */
</script>
