<template>
  <LoginStatus
    :title="title ?? $t('login.connection_failed', 'Connection Failed')"
  >
    <template #icon>
      <CircleAlert
        class="size-16 fill-destructive stroke-card"
        aria-hidden="true"
      />
    </template>
    <p
      v-if="message"
      class="text-muted-foreground"
      :class="reasons.length ? 'text-lg' : 'text-sm'"
    >
      {{ message }}
    </p>
    <ul
      v-if="reasons.length"
      class="mt-4 list-none space-y-1 p-0 text-lg break-words"
    >
      <li v-for="reason in reasons" :key="reason">
        {{ reason }}
      </li>
    </ul>
    <p v-if="detail" class="mt-2 text-xs/5 text-muted-foreground">
      {{ detail }}
    </p>
  </LoginStatus>
  <Button
    type="button"
    class="w-full rounded-lg tracking-[0.0892857143em] uppercase"
    @click="emit('retry')"
  >
    {{ $t("login.try_again", "Try Again") }}
  </Button>
</template>

<script setup lang="ts">
import LoginStatus from "@/components/login/LoginStatus.vue";
import { Button } from "@/components/ui/button";
import { CircleAlert } from "@lucide/vue";

defineProps<{
  /** The headline, for a failure that isn't a failed connection. */
  title: string | null;
  message: string | null;
  /** The server's own explanation, shown as it is. */
  detail: string | null;
  /** Why each way to connect failed, one line per way. */
  reasons: string[];
}>();

const emit = defineEmits<{ retry: [] }>();
</script>
