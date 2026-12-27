<template>
  <Accordion
    type="single"
    collapsible
    class="mb-6 rounded-xl border bg-card px-6 shadow-sm"
  >
    <AccordionItem value="technical-details" class="border-0">
      <AccordionTrigger class="items-center gap-2 py-4 hover:no-underline">
        <span class="flex items-center gap-2">
          <Info class="size-5" />
          {{ $t("settings.remote_access_technical_details") }}
        </span>
      </AccordionTrigger>
      <AccordionContent>
        <div class="my-6">
          <div class="mb-4 text-base font-semibold">
            {{ $t("settings.remote_access_connection_flow") }}
          </div>
          <div class="rounded-lg border p-6">
            <img
              :src="remoteAccessDiagram"
              alt="Remote Access Connection Flow"
              class="mx-auto block h-auto w-full max-w-[800px] rounded"
            />
          </div>
        </div>
        <div class="mt-6 flex flex-col gap-5">
          <div
            v-for="spec in specs"
            :key="spec.title"
            class="flex items-start gap-4 rounded-lg border bg-card/30 p-4 transition-colors hover:border-primary/20 hover:bg-card/50"
          >
            <div
              class="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
            >
              <component :is="spec.icon" class="size-6" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="mb-1 text-base font-semibold">
                {{ $t(spec.title) }}
              </div>
              <div class="text-sm leading-normal text-foreground/70">
                {{ $t(spec.description) }}
              </div>
            </div>
          </div>
        </div>
      </AccordionContent>
    </AccordionItem>
  </Accordion>
</template>

<script setup lang="ts">
import remoteAccessDiagram from "@/assets/remote-access-diagram.svg";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Info, LockKeyhole, Network, RadioTower } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{ usingHaCloud: boolean }>();

const specs = computed(() => [
  {
    icon: RadioTower,
    title: "settings.remote_access_signaling_server",
    description: "settings.remote_access_signaling_server_description",
  },
  {
    icon: Network,
    title: "settings.remote_access_protocol",
    description: props.usingHaCloud
      ? "settings.remote_access_protocol_optimized"
      : "settings.remote_access_protocol_basic",
  },
  {
    icon: LockKeyhole,
    title: "settings.remote_access_encryption",
    description: "settings.remote_access_encryption_description",
  },
]);
</script>
