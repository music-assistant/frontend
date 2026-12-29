<template>
  <DefineNotes>
    <MarkdownText
      :text="notes"
      :class="
        cn(NOTES_CLASS, inline ? 'max-h-[40dvh]' : 'max-h-[60dvh] text-sm')
      "
      data-testid="community-release-notes-text"
    />
    <a
      v-if="url"
      :href="url"
      target="_blank"
      rel="noopener noreferrer"
      class="text-primary no-underline hover:underline"
      :class="{ 'text-sm': !inline }"
      data-testid="community-release-notes-link"
      >{{ $t("settings.catalog.community.release_notes_link") }}</a
    >
  </DefineNotes>

  <Collapsible v-if="notes && inline" v-slot="{ open: expanded }">
    <CollapsibleTrigger as-child>
      <button
        type="button"
        :class="cn(TRIGGER_CLASS, 'inline-flex items-center gap-1')"
        :aria-label="$t('settings.catalog.community.whats_new_named', { name })"
        data-testid="community-whats-new"
      >
        {{ $t("settings.catalog.community.whats_new") }}
        <ChevronDown
          class="size-3.5 transition-transform"
          :class="{ 'rotate-180': expanded }"
          aria-hidden="true"
        />
      </button>
    </CollapsibleTrigger>
    <CollapsibleContent data-testid="community-release-notes">
      <div class="mt-1.5 flex flex-col gap-2 border-l-2 border-current pl-3">
        <ReuseNotes />
      </div>
    </CollapsibleContent>
  </Collapsible>
  <p v-else-if="notes || url" class="m-0">
    <template v-if="notes">
      <button
        type="button"
        :class="cn(TRIGGER_CLASS, 'text-sm')"
        :aria-label="$t('settings.catalog.community.whats_new_named', { name })"
        data-testid="community-whats-new"
        @click="open = true"
      >
        {{ $t("settings.catalog.community.whats_new") }}
      </button>
      <Dialog v-model:open="open">
        <DialogContent
          class="sm:max-w-[520px]"
          :aria-describedby="undefined"
          data-testid="community-release-notes"
        >
          <DialogHeader>
            <DialogTitle>
              {{
                $t("settings.catalog.community.whats_new_title", {
                  name,
                  version,
                })
              }}
            </DialogTitle>
          </DialogHeader>
          <ReuseNotes />
        </DialogContent>
      </Dialog>
    </template>
    <a
      v-else
      :href="url"
      target="_blank"
      rel="noopener noreferrer"
      class="text-primary no-underline hover:underline"
      :aria-label="$t('settings.catalog.community.whats_new_named', { name })"
      data-testid="community-release-link"
      >{{ $t("settings.catalog.community.whats_new") }}</a
    >
  </p>
</template>

<script setup lang="ts">
import MarkdownText from "@/components/MarkdownText.vue";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { $t } from "@/plugins/i18n";
import { ChevronDown } from "@lucide/vue";
import { createReusableTemplate } from "@vueuse/core";
import { ref } from "vue";

interface Props {
  name: string;
  version: string | null;
  // the release notes as markdown, when there are any
  notes?: string | null;
  // the release page, only an https address
  url?: string;
  // show the notes in place, collapsed, instead of in a dialog
  inline?: boolean;
}

defineProps<Props>();

const TRIGGER_CLASS =
  "cursor-pointer border-0 bg-transparent p-0 text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary";

// a heading in the notes, such as "What's changed", stays the size of the text
const NOTES_CLASS =
  "overflow-y-auto [&_:is(h1,h2,h3,h4,h5,h6)]:text-[1em] [&_:is(h1,h2,h3,h4,h5,h6)]:leading-[inherit] [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold";

const [DefineNotes, ReuseNotes] = createReusableTemplate();

const open = ref(false);
</script>
