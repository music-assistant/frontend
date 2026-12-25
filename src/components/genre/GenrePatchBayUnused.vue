<template>
  <div class="text-sm">
    <button
      type="button"
      class="focus-visible:ring-ring/50 ml-auto block rounded-2xl px-2 py-1 text-right text-[13px] text-[rgba(var(--v-theme-on-surface),0.6)] outline-none hover:bg-accent focus-visible:ring-[3px]"
      :aria-expanded="open"
      @click="open = !open"
    >
      {{
        $t(
          "genre_manage.patchbay_unused_aliases",
          { count: aliases.length },
          aliases.length,
        )
      }}
    </button>
    <ul v-if="open" class="m-0 mt-1 list-none space-y-1 p-0">
      <li
        v-for="alias in aliases"
        :key="alias"
        class="flex items-center justify-end gap-1"
      >
        <span
          class="min-w-0 truncate rounded-2xl border border-dashed px-3 py-1 opacity-60"
        >
          {{ formatAliasName(alias) }}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          :title="$t('remove_alias')"
          :aria-label="$t('remove_alias')"
          @click="emit('remove', alias)"
        >
          <Trash2 class="size-4" />
        </Button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { formatAliasName } from "@/helpers/utils";
import { Trash2 } from "@lucide/vue";
import { ref } from "vue";

defineProps<{ aliases: string[] }>();
const emit = defineEmits<{ remove: [alias: string] }>();

const open = ref(false);
</script>
