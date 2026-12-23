<template>
  <form class="grid gap-6" @submit.prevent="submit">
    <div class="grid gap-1">
      <h2 class="text-base font-semibold">
        {{ $t("room_correction.save.title") }}
      </h2>
      <p class="text-sm text-muted-foreground">
        {{ $t("room_correction.save.text", [playerName]) }}
      </p>
    </div>
    <div class="grid gap-3">
      <Label :for="inputId">{{ $t("room_correction.save.name") }}</Label>
      <Input :id="inputId" v-model="name" :aria-describedby="hintId" />
      <p :id="hintId" class="text-sm text-muted-foreground">
        {{ $t("room_correction.save.name_hint") }}
      </p>
    </div>
    <RcActions>
      <template #start>
        <slot name="start" />
      </template>
      <Button type="submit" :loading="busy">
        <Check />
        {{ $t("room_correction.save.submit") }}
      </Button>
    </RcActions>
  </form>
</template>

<script setup lang="ts">
import { useId } from "vue";
import { Check } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import RcActions from "./RcActions.vue";

defineProps<{ playerName: string; busy: boolean }>();
const emit = defineEmits<{ save: [name: string | null] }>();

const inputId = useId();
const hintId = useId();
// kept by the caller, so going back does not lose what was typed
const name = defineModel<string>("name", { default: "" });
function submit() {
  emit("save", name.value.trim() || null);
}
</script>
