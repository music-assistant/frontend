<template>
  <div class="grid gap-6">
    <section class="grid gap-1 rounded-lg border p-4">
      <h3 class="text-sm font-medium">
        {{ $t("room_correction.setup.checklist_title") }}
      </h3>
      <ul class="grid divide-y divide-border text-sm">
        <li
          v-for="item in CHECKLIST"
          :key="item"
          class="flex gap-2.5 py-2 last:pb-0"
        >
          <Check class="mt-0.5 size-4 shrink-0 text-primary" />
          {{ $t(`room_correction.setup.checklist.${item}`) }}
        </li>
      </ul>
    </section>

    <FieldSet>
      <FieldLegend variant="label" class="mb-0">
        {{ $t("room_correction.setup.listening") }}
      </FieldLegend>
      <RadioGroup
        :model-value="mode"
        class="grid gap-3 sm:grid-cols-2"
        @update:model-value="(value) => (mode = value as RoomCorrectionMode)"
      >
        <FieldLabel
          v-for="option in MODES"
          :key="option.mode"
          class="border-border"
          :for="`${formId}-${option.mode}`"
        >
          <Field orientation="horizontal" class="items-start">
            <FieldContent>
              <FieldTitle>
                <component
                  :is="option.icon"
                  class="size-4 text-muted-foreground"
                />
                {{ $t(`room_correction.setup.mode_${option.mode}`) }}
              </FieldTitle>
              <FieldDescription>
                {{
                  $t(`room_correction.setup.mode_${option.mode}_description`)
                }}
              </FieldDescription>
              <FieldDescription v-if="option.mode === 'room'">
                {{ $t("room_correction.setup.mode_room_note") }}
              </FieldDescription>
            </FieldContent>
            <RadioGroupItem
              :id="`${formId}-${option.mode}`"
              :value="option.mode"
            />
          </Field>
        </FieldLabel>
      </RadioGroup>
    </FieldSet>

    <Alert v-if="refusal" variant="warning">
      <TriangleAlert />
      <AlertDescription>{{ refusal }}</AlertDescription>
    </Alert>

    <ul class="grid gap-2 text-sm text-muted-foreground">
      <li class="flex gap-2.5">
        <Clock class="mt-0.5 size-4 shrink-0" />
        {{ $t("room_correction.setup.time_note") }}
      </li>
      <li class="flex gap-2.5">
        <Volume1 class="mt-0.5 size-4 shrink-0" />
        {{ $t("room_correction.setup.volume_note") }}
      </li>
    </ul>

    <Field orientation="horizontal" class="rounded-lg border p-4">
      <FieldContent>
        <FieldLabel :for="`${formId}-mono`">
          {{ $t("room_correction.setup.mono") }}
        </FieldLabel>
        <FieldDescription>
          {{ $t("room_correction.setup.mono_description") }}
        </FieldDescription>
      </FieldContent>
      <Switch :id="`${formId}-mono`" v-model="mono" />
    </Field>

    <Field orientation="horizontal" class="rounded-lg border p-4">
      <FieldContent>
        <FieldLabel :for="`${formId}-keep`">
          {{ $t("room_correction.setup.keep_recordings") }}
        </FieldLabel>
        <FieldDescription>
          {{ $t("room_correction.setup.keep_recordings_description") }}
        </FieldDescription>
      </FieldContent>
      <Switch :id="`${formId}-keep`" v-model="keepRecordings" />
    </Field>

    <RcActions>
      <template #start>
        <Button variant="outline" @click="emit('cancel')">
          {{ $t("cancel") }}
        </Button>
      </template>
      <Button
        :loading="busy"
        @click="emit('start', { mode, mono, keepRecordings })"
      >
        {{ $t("room_correction.setup.next") }}
      </Button>
    </RcActions>
  </div>
</template>

<script setup lang="ts">
import { ref, useId, type Component } from "vue";
import { Armchair, Check, Clock, TriangleAlert, Volume1 } from "@lucide/vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import type {
  RoomCorrectionMode,
  RoomCorrectionStartOptions,
} from "@/composables/room-correction/types";
import { $t } from "@/plugins/i18n";
import RcActions from "./RcActions.vue";
import RcRoomPlanIcon from "./RcRoomPlanIcon.vue";

defineProps<{
  refusal: string | null;
  busy: boolean;
}>();
const emit = defineEmits<{
  start: [options: RoomCorrectionStartOptions];
  cancel: [];
}>();

const MODES: { mode: RoomCorrectionMode; icon: Component }[] = [
  { mode: "seat", icon: Armchair },
  { mode: "room", icon: RcRoomPlanIcon },
];

const CHECKLIST = ["speaker_eq", "volume", "music"] as const;

const formId = useId();
const mode = ref<RoomCorrectionMode>("seat");
const mono = ref(false);
const keepRecordings = ref(false);
</script>
