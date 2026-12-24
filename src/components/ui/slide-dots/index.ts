import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";

export { default as SlideDots } from "./SlideDots.vue";

// the dots of the slides not shown; the one shown is always the primary pill
export const slideDotVariants = cva("w-1.5", {
  variants: {
    variant: {
      default: "bg-muted-foreground/40 group-hover:bg-muted-foreground/70",
      // on artwork under a dark scrim, in both themes
      "on-dark": "bg-white/45 group-hover:bg-white/70",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});
export type SlideDotVariants = VariantProps<typeof slideDotVariants>;
