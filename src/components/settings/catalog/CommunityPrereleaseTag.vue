<template>
  <Badge
    v-if="isCommunityPrerelease(provider, version)"
    variant="outline"
    class="h-5 rounded-md px-1.5 text-[11px] leading-none"
    data-testid="community-prerelease-tag"
  >
    {{ $t("settings.catalog.community.prerelease") }}
  </Badge>
</template>

<script setup lang="ts">
import { Badge } from "@/components/ui/badge";
import { isCommunityPrerelease } from "@/helpers/community_catalog";
import type { CommunityProvider } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";

interface Props {
  provider: CommunityProvider;
  // the version shown beside it; an ordinary one shows no tag
  version: string | null;
}

defineProps<Props>();
</script>
