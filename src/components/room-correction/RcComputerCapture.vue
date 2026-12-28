<template>
  <section class="grid content-start gap-4 rounded-lg border p-4">
    <div class="flex items-start gap-3">
      <span
        class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
      >
        <Laptop class="size-5" />
      </span>
      <div class="grid gap-1">
        <h3 class="font-medium">
          {{ $t("room_correction.mic.computer") }}
        </h3>
        <p class="text-sm text-muted-foreground">
          {{ $t("room_correction.mic.computer_description") }}
        </p>
      </div>
    </div>
    <div v-if="!inputs.length" class="grid justify-items-start gap-2">
      <p class="text-sm text-muted-foreground">
        {{ $t("room_correction.mic.no_inputs") }}
      </p>
      <Button variant="outline" size="sm" @click="emit('refresh')">
        {{ $t("room_correction.mic.look_again") }}
      </Button>
    </div>
    <template v-else>
      <div class="grid gap-2">
        <Label for="rc-computer-device">
          {{ $t("room_correction.mic.device") }}
        </Label>
        <NativeSelect
          id="rc-computer-device"
          v-model="deviceId"
          class="w-full"
          :disabled="starting"
          @focus="emit('refresh')"
        >
          <NativeSelectOption
            v-for="input in inputs"
            :key="input.id"
            :value="input.id"
          >
            {{ input.name }}
          </NativeSelectOption>
        </NativeSelect>
      </div>
      <div v-if="device && device.channels > 1" class="grid gap-2">
        <Label for="rc-computer-channel">
          {{ $t("room_correction.mic.input") }}
        </Label>
        <NativeSelect
          id="rc-computer-channel"
          v-model="channel"
          class="w-full"
          :disabled="starting"
        >
          <NativeSelectOption
            v-for="index in device.channels"
            :key="index"
            :value="index - 1"
          >
            {{ $t("room_correction.mic.input_number", { number: index }) }}
          </NativeSelectOption>
        </NativeSelect>
      </div>
      <Button
        class="justify-self-start max-sm:w-full"
        :loading="starting"
        :disabled="!device"
        @click="device && emit('start', device.id, channel)"
      >
        {{ $t("room_correction.mic.use_this_device") }}
      </Button>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Laptop } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { AudioInput } from "@/plugins/companion";
import { $t } from "@/plugins/i18n";

const props = defineProps<{
  inputs: AudioInput[];
  starting: boolean;
}>();
const emit = defineEmits<{
  start: [deviceId: string, channel: number];
  refresh: [];
}>();

const deviceId = ref("");
const channel = ref(0);

const device = computed(() =>
  props.inputs.find((input) => input.id === deviceId.value),
);

// an input plugged in after the list was empty, or one that went away
watch(
  () => props.inputs,
  (inputs) => {
    if (device.value) return;
    deviceId.value =
      (inputs.find((input) => input.isDefault) ?? inputs[0])?.id ?? "";
  },
  { immediate: true },
);
watch(deviceId, () => (channel.value = 0));
</script>
