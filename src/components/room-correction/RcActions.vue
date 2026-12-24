<template>
  <!-- phones stack the buttons full width, the main action on top -->
  <div
    class="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between"
  >
    <div class="flex flex-col gap-2 *:w-full sm:flex-row sm:*:w-auto">
      <slot name="start" />
    </div>
    <div
      class="flex flex-col-reverse gap-2 *:w-full sm:flex-row sm:flex-wrap sm:justify-end sm:*:w-auto"
    >
      <slot />
    </div>
  </div>
</template>
