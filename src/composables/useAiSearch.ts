import { api } from "@/plugins/api";
import type { AISearchSuggestion, MediaType } from "@/plugins/api/interfaces";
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
  | { kind: "failed" };

export interface AiSearchOptions {
  // whether the search window is open
  isOpen: Ref<boolean>;
  // the text in the search box
  query: Ref<string>;
  // selected media types; an empty selection searches all types
  mediaTypes: Ref<MediaType[]>;
  // changes with every filter of the search
  filterKey: Ref<string>;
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
  const { isOpen, query, mediaTypes, filterKey, search } = options;

  // undefined = no AI search for this user
  const engineName = ref<string>();
  const requesting = ref(false);
  const line = ref<AiSearchLine>();
  const suggestedTexts = ref(new Set<string>());
  // guards late answers: bumped when what the answer was asked for is gone
  let contextId = 0;

  const available = computed(() => engineName.value !== undefined);
  // whether the text in the search box came from the AI service
  const isSuggestedText = computed(() =>
    suggestedTexts.value.has(normalize(query.value)),
  );

  const dismissLine = function () {
    line.value = undefined;
  };

  const searchWithAi = async function () {
    const typedText = query.value;
    if (requesting.value || !typedText.trim()) return;
    const askedContextId = contextId;
    requesting.value = true;
    let suggestions: AISearchSuggestion[] | undefined;
    try {
      suggestions = await api.getAISearchSuggestions(
        typedText.trim(),
        mediaTypes.value.length ? [...mediaTypes.value] : undefined,
      );
    } catch {
      suggestions = undefined;
    } finally {
      requesting.value = false;
    }
    if (askedContextId !== contextId) return;
    if (!suggestions) {
      line.value = { kind: "failed" };
    } else if (!suggestions.length) {
      line.value = { kind: "no_suggestion" };
    } else {
      for (const suggestion of suggestions) {
        suggestedTexts.value.add(normalize(suggestion.search_query));
      }
      showSuggestion(typedText, suggestions, suggestions[0]);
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
    query.value = current.search_query;
    search();
    // last, as the new text and the search each dismiss the line
    line.value = { kind: "searched", typedText, suggestions, current };
  };

  const checkAvailability = async function () {
    if (authManager.isPartyGuest()) {
      engineName.value = undefined;
      return;
    }
    try {
      engineName.value = (await api.getAISearchInfo())?.engine_name;
    } catch {
      engineName.value = undefined;
    }
  };

  watch(isOpen, (opened) => {
    if (opened) void checkAvailability();
  });

  // sync, so a text that is changed and changed back still counts as a change
  watch(
    [query, filterKey, isOpen],
    () => {
      contextId += 1;
      dismissLine();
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
    isSuggestedText,
    dismissLine,
    searchWithAi,
    searchSuggestion,
    searchTypedText,
  };
}

const normalize = (text: string): string => text.trim().toLowerCase();
