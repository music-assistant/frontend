import { api } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import type {
  AISearchInfo,
  AISearchSuggestion,
  MediaType,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { computed, onScopeDispose, ref, watch, type Ref } from "vue";

/** What the search window says about the last answer of the AI service. */
export type AiSearchLine =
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
  // runs the ordinary search for the text in the search box
  search: () => void;
}

/**
 * Turns the text in the search box into a concrete search with the AI service
 * of the user.
 *
 * Nothing is sent to that service until `searchWithAi` is called. `line` holds
 * what to show about its answer and goes away once the text, the filters or the
 * open state change; call `dismissLine` when the user runs another search.
 */
export function useAiSearch(options: AiSearchOptions) {
  const { isOpen, query, mediaTypes, filterKey, canSearch, search } = options;

  // null = no AI search for this user
  const info = ref<AISearchInfo | null>(null);
  const requesting = ref(false);
  const line = ref<AiSearchLine>();
  // the text the AI last put in the search box
  const suggestedText = ref<string>();
  // the typed text that suggestion stands for
  let describedText = "";
  // guards late answers: bumped when what the answer was asked for is gone
  let contextId = 0;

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
  // whether the text in the search box came from the AI service
  const isSuggestedText = computed(
    () =>
      suggestedText.value !== undefined &&
      normalize(query.value) === normalize(suggestedText.value),
  );

  /** Remove the line and ignore an answer that is still on its way. */
  const dismissLine = function () {
    contextId += 1;
    line.value = undefined;
  };

  const searchWithAi = async function () {
    // the AI's own suggestion in the box stands for the text the user typed
    const typedText = isSuggestedText.value ? describedText : query.value;
    if (requesting.value || !canSearch(typedText)) return;
    const askedContextId = contextId;
    requesting.value = true;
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
    } finally {
      requesting.value = false;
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
    query.value = line.value.typedText;
    dismissLine();
    search();
  };

  const showSuggestion = function (
    typedText: string,
    suggestions: AISearchSuggestion[],
    current: AISearchSuggestion,
  ) {
    suggestedText.value = current.search_query;
    describedText = typedText;
    query.value = current.search_query;
    search();
    // last, as the new text and the search each dismiss the line
    line.value = { kind: "searched", typedText, suggestions, current };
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
  watch([query, filterKey, isOpen], dismissLine, { flush: "sync" });

  onScopeDispose(() => {
    contextId += 1;
  });

  return {
    engineName,
    available,
    requesting,
    line,
    isSuggestedText,
    dismissLine,
    searchWithAi,
    searchSuggestion,
    searchTypedText,
  };
}

const normalize = (text: string): string => text.trim().toLowerCase();
