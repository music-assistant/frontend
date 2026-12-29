<template>
  <!-- Fills the screen by itself, as the page shows outside the app layout.
       Margins that change on a phone are arbitrary values here: a class like
       mb-6 is also one of Vuetify, whose rule beats the phone variant. -->
  <div class="h-screen bg-background text-foreground">
    <!-- A class and not v-show: the display utilities are !important and beat
         its inline style -->
    <main
      :class="visible ? 'flex' : 'hidden'"
      class="login-page h-full animate-in flex-col overflow-x-hidden overflow-y-auto duration-300 ease-in fade-in"
    >
      <div
        class="m-auto w-full p-3 max-[500px]:p-2 min-[600px]:max-w-[83.3333%] md:max-w-lg"
      >
        <Card
          class="block rounded-[24px] p-8 shadow-xl max-[500px]:p-5"
          data-testid="login-card"
        >
          <header class="mb-[1.5rem] text-center max-[500px]:mb-4">
            <img
              src="@/assets/icon.svg"
              alt="Music Assistant"
              class="mb-[1rem] inline-block size-20 max-[500px]:mb-3 max-[500px]:size-15"
            />
            <h1 class="text-2xl font-bold max-[500px]:text-xl/8">
              Music Assistant
            </h1>
            <p
              class="mt-[0.5rem] text-sm/[1.5] text-muted-foreground max-[500px]:mt-1 max-[500px]:text-[0.8125rem]/[1.5]"
            >
              Your Music, Your Way
            </p>
          </header>

          <slot />
        </Card>

        <footer class="mt-[1.5rem] text-center max-[500px]:mt-4">
          <!-- inline flow on a phone, so a wrapped line keeps the icon at its
               start rather than on a line of its own -->
          <a
            href="https://www.openhomefoundation.org/"
            target="_blank"
            rel="noopener noreferrer"
            class="flex items-center justify-center text-xs/5 tracking-[0.4px] text-muted-foreground no-underline transition-opacity hover:opacity-70 max-[500px]:block max-[500px]:text-balance"
          >
            <span
              class="ohf-icon h-4 shrink-0 bg-current max-[500px]:inline-block max-[500px]:h-3.5 max-[500px]:align-middle"
              aria-hidden="true"
            ></span>
            <span class="ml-[4px] max-[500px]:ml-[3px]"
              >Music Assistant is a product from the Open Home Foundation</span
            >
          </a>
        </footer>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { Card } from "@/components/ui/card";

defineProps<{
  /** Whether the page shows; only its background does until then. */
  visible: boolean;
}>();
</script>

<style scoped>
.login-page {
  padding: var(--device-inset-top) var(--device-inset-right)
    var(--device-inset-bottom) var(--device-inset-left);
}

.ohf-icon {
  aspect-ratio: 240 / 356;
  mask: url("@/assets/open-home-foundation-icon.svg") center / contain no-repeat;
}
</style>
