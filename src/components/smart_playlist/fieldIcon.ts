import ExplicitIcon from "@/components/icons/ExplicitIcon.vue";
import type { RuleField } from "@/composables/smart-playlist/useSmartPlaylistRulesForm";
import {
  Ban,
  CalendarRange,
  Disc3,
  Folder,
  Gauge,
  Heart,
  History,
  Music4,
  Mic2,
  Play,
  Star,
  Tags,
  Timer,
  Zap,
} from "@lucide/vue";
import { match } from "ts-pattern";
import type { Component } from "vue";

export function fieldIcon(field: RuleField): Component {
  return match(field)
    .with("genre", () => Tags)
    .with("artist", () => Mic2)
    .with("album", () => Disc3)
    .with("album_type", () => Disc3)
    .with("folder", () => Folder)
    .with("favorite", () => Heart)
    .with("year", () => CalendarRange)
    .with("explicit", () => ExplicitIcon)
    .with("duration", () => Timer)
    .with("last_played", () => History)
    .with("rating", () => Star)
    .with("play_count", () => Play)
    .with("bpm", () => Gauge)
    .with("musical_key", () => Music4)
    .with("energy", () => Zap)
    .with("favorited_within", () => Heart)
    .otherwise(() => Ban);
}
