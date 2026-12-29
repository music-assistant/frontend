<template>
  <Teleport v-if="open || mounted" to="body">
    <!-- slides this panel and not the card in it, whose own transition fades it
         back in when it is opened again right after a swipe -->
    <Transition
      appear
      enter-active-class="motion-safe:transition-transform motion-safe:duration-[225ms] motion-safe:ease-[cubic-bezier(0,0,0.2,1)]"
      enter-from-class="motion-safe:translate-y-[calc(50vh+50%)]"
      leave-active-class="motion-safe:transition-transform motion-safe:duration-[125ms] motion-safe:ease-[cubic-bezier(0.4,0,1,1)]"
      leave-to-class="motion-safe:translate-y-[calc(50vh+50%)]"
      @after-leave="mounted = false"
    >
      <div
        v-show="open"
        ref="panel"
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        class="pointer-events-auto fixed inset-0 z-[9000] outline-none"
      >
        <slot />
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import router from "@/plugins/router";
import { useEventListener } from "@vueuse/core";
import { onBeforeUnmount, ref, watch } from "vue";

const props = defineProps<{ open: boolean }>();

const panel = ref<HTMLElement>();
// the content stays until the panel has slid away
const mounted = ref(false);
let focusMoved = false;

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    mounted.value = true;
    focusMoved = false;
  },
  { immediate: true },
);

// Opening leaves the focus on the page behind, so the first Tab enters the panel.
useEventListener(document, "focusin", () => {
  focusMoved = true;
});
useEventListener(document, "keydown", (event) => {
  if (event.key !== "Tab" || !props.open || focusMoved) return;
  event.preventDefault();
  panel.value
    ?.querySelector<HTMLElement>("button:not([disabled]), [tabindex='0']")
    ?.focus();
});

// Back does nothing while the panel is open. The router's history also hears of
// it in the Home Assistant app panel, where this window gets no popstate.
let wentBack = false;
const stopListening = router.options.history.listen((_to, _from, info) => {
  wentBack = info.direction === "back";
  setTimeout(() => (wentBack = false));
});
const removeGuard = router.beforeEach(() => !(props.open && wentBack));
onBeforeUnmount(() => {
  stopListening();
  removeGuard();
});
</script>
