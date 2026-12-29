<!--
  Cover of what is playing, which fades in once it has loaded.
-->
<template>
  <div class="flex h-full w-full items-start">
    <Transition
      enter-active-class="motion-safe:transition-opacity motion-safe:duration-300"
      leave-active-class="motion-safe:transition-opacity motion-safe:duration-300"
      enter-from-class="motion-safe:opacity-0"
      leave-to-class="motion-safe:opacity-0"
    >
      <img
        v-show="loaded"
        class="w-full object-contain"
        :class="fill ? 'h-full' : 'max-h-full rounded'"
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
  /** Fit the cover centered in its box, instead of at the top with rounded corners. */
  fill?: boolean;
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
