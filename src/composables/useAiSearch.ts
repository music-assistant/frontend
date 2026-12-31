import { api } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import type {
  AISearchInfo,
  AISearchSuggestion,
  MediaType,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { computed, onScopeDispose, ref, watch, type Ref } from "vue";

/** What the search window says about the AI service and its last answer. */
export type AiSearchLine =
  | { kind: "asking" }
  | {
      kind: "searched";
      typedText: string;
      suggestions: AISearchSuggestion[];
      current: AISearchSuggestion;
    }
  | { kind: "no_suggestion" }
  // the reason is the server's own, for the user to read
  | { kind: "failed"; reason?: string };

export interface AiSearchOptions {
  // whether the search window is open
  isOpen: Ref<boolean>;
  // the text in the search box
  query: Ref<string>;
  // selected media types; an empty selection searches all types
  mediaTypes: Ref<MediaType[]>;
  // changes with every filter of the search
  filterKey: Ref<string>;
  // whether the ordinary search accepts a text
  canSearch: (text: string) => boolean;
  // runs the ordinary search for a text
  search: (text: string) => void;
}

/**
 * Turns the text in the search box into a concrete search with the AI service
 * of the user. The text in the box stays as the user typed it.
 *
 * Nothing is sent to that service until `searchWithAi` is called. `line` holds
 * what to show about the request and its answer. It goes away once the text
 * changes; call `dismissLine` when the user runs another search. A change of the
 * filters or the open state keeps only a line about results that are shown.
 */
export function useAiSearch(options: AiSearchOptions) {
  const { isOpen, query, mediaTypes, filterKey, canSearch, search } = options;

  // null = no AI search for this user
  const info = ref<AISearchInfo | null>(null);
  const line = ref<AiSearchLine>();
  // guards late answers: bumped when what the answer was asked for is gone
  let contextId = 0;

  const requesting = computed(() => line.value?.kind === "asking");
  const engineName = computed(() => info.value?.engine_name);
  // whether the AI service can suggest something for the selected media types
  const available = computed(() => {
    const suggestedTypes = info.value?.media_types;
    if (!suggestedTypes) return false;
    return (
      !mediaTypes.value.length ||
      mediaTypes.value.some((mediaType) => suggestedTypes.includes(mediaType))
    );
  });

  /** Remove the line and ignore an answer that is still on its way. */
  const dismissLine = function () {
    contextId += 1;
    line.value = undefined;
  };

  const searchWithAi = async function () {
    const typedText = query.value;
    if (requesting.value || !canSearch(typedText)) return;
    const askedContextId = contextId;
    line.value = { kind: "asking" };
    let suggestions: AISearchSuggestion[] = [];
    let failure: AiSearchLine | undefined;
    try {
      suggestions = await api.getAISearchSuggestions(
        typedText.trim(),
        mediaTypes.value.length ? [...mediaTypes.value] : undefined,
      );
    } catch (err) {
      failure = {
        kind: "failed",
        reason: err instanceof ApiCommandError ? err.details : undefined,
      };
    }
    if (askedContextId !== contextId) return;
    const usable = suggestions.filter((suggestion) =>
      canSearch(suggestion.search_query),
    );
    if (failure) {
      line.value = failure;
    } else if (!usable.length) {
      line.value = { kind: "no_suggestion" };
    } else {
      showSuggestion(typedText, usable, usable[0]);
    }
  };

  /** Search for another suggestion of the last answer. */
  const searchSuggestion = function (suggestion: AISearchSuggestion) {
    if (line.value?.kind !== "searched") return;
    showSuggestion(line.value.typedText, line.value.suggestions, suggestion);
  };

  /** Search for the text the user typed instead of what the AI made of it. */
  const searchTypedText = function () {
    if (line.value?.kind !== "searched") return;
    dismissLine();
    search(query.value);
  };

  const showSuggestion = function (
    typedText: string,
    suggestions: AISearchSuggestion[],
    current: AISearchSuggestion,
  ) {
    line.value = { kind: "searched", typedText, suggestions, current };
    search(current.search_query);
  };

  const checkAvailability = async function () {
    if (authManager.isPartyGuest()) {
      info.value = null;
      return;
    }
    try {
      info.value = await api.getAISearchInfo();
    } catch {
      info.value = null;
    }
  };

  watch(isOpen, (opened) => {
    if (opened) void checkAvailability();
  });

  // sync, so a text that is changed and changed back still counts as a change
  watch(query, dismissLine, { flush: "sync" });
  watch(
    [filterKey, isOpen],
    () => {
      if (line.value?.kind !== "searched") dismissLine();
    },
    { flush: "sync" },
  );

  onScopeDispose(() => {
    contextId += 1;
  });

  return {
    engineName,
    available,
    requesting,
    line,
    dismissLine,
    searchWithAi,
    searchSuggestion,
    searchTypedText,
  };
}
