<!--
  Cover of what is playing, which fades in once it has loaded.
-->
<template>
  <div
    class="flex w-full items-start"
    :class="
      square
        ? 'aspect-square overflow-hidden rounded-[10px] shadow-[0_8px_24px_rgba(0,0,0,0.25)]'
        : 'h-full'
    "
  >
    <Transition
      enter-active-class="motion-safe:transition-opacity motion-safe:duration-300"
      leave-active-class="motion-safe:transition-opacity motion-safe:duration-300"
      enter-from-class="motion-safe:opacity-0"
      leave-to-class="motion-safe:opacity-0"
    >
      <img
        v-show="loaded"
        class="w-full object-contain"
        :class="square ? 'aspect-square' : 'max-h-full rounded'"
        :src="src"
        :alt="$t('tooltip.artwork')"
        @load="loaded = true"
        @error="emit('error')"
      />
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";

interface Props {
  src: string;
  /** Show the cover on a square card as wide as its parent, instead of at the top of its parent. */
  square?: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  error: [];
}>();

const loaded = ref(false);

watch(
  () => props.src,
  () => {
    loaded.value = false;
  },
);
</script>
