<template>
  <p v-if="notes || url" class="m-0">
    <template v-if="notes">
      <button
        type="button"
        class="cursor-pointer border-0 bg-transparent p-0 text-sm text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
        :aria-label="$t('settings.catalog.community.whats_new_named', { name })"
        data-testid="community-installed-whats-new"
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
          <MarkdownText
            :text="notes"
            class="max-h-[60dvh] overflow-y-auto text-sm"
            data-testid="community-release-notes-text"
          />
          <a
            v-if="url"
            :href="url"
            target="_blank"
            rel="noopener noreferrer"
            class="text-sm text-primary no-underline hover:underline"
            data-testid="community-release-notes-link"
            >{{ $t("settings.catalog.community.release_notes_link") }}</a
          >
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
      data-testid="community-installed-release-link"
      >{{ $t("settings.catalog.community.whats_new") }}</a
    >
  </p>
</template>

<script setup lang="ts">
import MarkdownText from "@/components/MarkdownText.vue";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { $t } from "@/plugins/i18n";
import { ref } from "vue";

interface Props {
  name: string;
  version: string | null;
  // the release notes as markdown, when there are any
  notes?: string | null;
  // the release page, only an https address
  url?: string;
}

defineProps<Props>();

const open = ref(false);
</script>
