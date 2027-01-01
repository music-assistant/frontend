import { getCommunityLinkUrl } from "@/helpers/community_catalog";
import { getExternalLinkUrl } from "@/helpers/utils";
import {
  type ProviderConfig,
  type ProviderInstance,
  type ProviderManifest,
  ProviderOffering,
  ProviderStage,
  ProviderStatus,
  ProviderTier,
  ProviderType,
} from "@/plugins/api/interfaces";

const PROVIDER_STATUS_TRANSLATION_KEYS: Record<ProviderStatus, string> = {
  [ProviderStatus.LOADED]: "settings.provider_status_loaded",
  [ProviderStatus.LOADING]: "settings.provider_status_loading",
  [ProviderStatus.DISABLED]: "settings.provider_status_disabled",
  [ProviderStatus.AUTH_REQUIRED]: "settings.provider_status_auth_required",
  [ProviderStatus.INCOMPATIBLE]: "settings.provider_status_incompatible",
  [ProviderStatus.ERROR]: "settings.provider_status_error",
  [ProviderStatus.UNAVAILABLE]: "settings.provider_status_unavailable",
};

const PROVIDER_STAGE_TRANSLATION_KEYS: Record<ProviderStage, string> = {
  [ProviderStage.ALPHA]: "settings.stage.options.alpha",
  [ProviderStage.BETA]: "settings.stage.options.beta",
  [ProviderStage.STABLE]: "settings.stage.options.stable",
  [ProviderStage.EXPERIMENTAL]: "settings.stage.options.experimental",
  [ProviderStage.UNMAINTAINED]: "settings.stage.options.unmaintained",
  [ProviderStage.DEPRECATED]: "settings.stage.options.deprecated",
};

// the organisation handle marks a provider the project owns; it names no maintainer
const PROJECT_CODEOWNER = "@music-assistant";

const SUPPORT_ISSUES_URL = "https://github.com/music-assistant/support/issues";
// the support repository's issue form for problem reports
const SUPPORT_BUG_REPORT_TEMPLATE = "1_bug_report.yml";
// GitHub refuses a link to a new issue that is much longer than this
const MAX_ISSUE_URL_LENGTH = 8000;
// the fields of the issue form that are shortened, in this order, while the link
// to a new issue is too long
const SHORTENED_ISSUE_FIELDS = ["ai_analysis", "what_happened", "additional"];

// Support labels predate some provider domains and do not always use the same name.
const PROVIDER_SUPPORT_LABELS: Record<string, string> = {
  airplay_receiver: "airplay",
  opensubsonic: "subsonic",
  podcast_index: "podcast",
  podcastfeed: "podcast",
  sonos_s1: "sonos",
  spotify_connect: "Spotify Connect",
  subsonic_scrobble: "subsonic",
  sync_group: "Groups",
  universal_group: "Universal Group",
  ytmusic: "youtube_music",
};

export const canReconfigureProvider = (
  status?: ProviderStatus | null,
  hasSetupFlow?: boolean,
  enabled: boolean = true,
) => enabled && hasSetupFlow === true && status !== ProviderStatus.INCOMPATIBLE;

export const providerRequiresReconfiguration = (
  status?: ProviderStatus | null,
  hasSetupFlow?: boolean,
  enabled: boolean = true,
) =>
  status === ProviderStatus.AUTH_REQUIRED &&
  canReconfigureProvider(status, hasSetupFlow, enabled);

/**
 * Whether a provider status needs the attention of the user; the last error of
 * the provider says why.
 */
export const isProviderErrorStatus = (status?: ProviderStatus | null) =>
  status === ProviderStatus.AUTH_REQUIRED ||
  status === ProviderStatus.INCOMPATIBLE ||
  status === ProviderStatus.ERROR ||
  status === ProviderStatus.UNAVAILABLE;

// A retired provider fails to load as INCOMPATIBLE (the server reuses
// UnsupportedSystemError), so the stage is what tells the two apart.
export const getProviderStatusTranslationKey = (
  status?: ProviderStatus | null,
  stage?: ProviderStage | string | null,
) => {
  if (
    status === ProviderStatus.INCOMPATIBLE &&
    stage === ProviderStage.DEPRECATED
  )
    return "settings.provider_status_retired";
  return (
    (status && PROVIDER_STATUS_TRANSLATION_KEYS[status]) ??
    "settings.provider_status_unknown"
  );
};

// Returns undefined for an absent or unrecognised stage so callers can skip the badge
// entirely rather than render a raw key.
export const getProviderStageTranslationKey = (
  stage?: ProviderStage | string | null,
) => {
  if (!stage) return undefined;
  return Object.prototype.hasOwnProperty.call(
    PROVIDER_STAGE_TRANSLATION_KEYS,
    stage,
  )
    ? PROVIDER_STAGE_TRANSLATION_KEYS[stage as ProviderStage]
    : undefined;
};

// Stable is the norm, so only the stages that warrant a warning get a badge.
export const shouldShowStageBadge = (stage?: ProviderStage | string | null) =>
  stage !== ProviderStage.STABLE && !!getProviderStageTranslationKey(stage);

export const getProviderSupportIssuesUrl = (domain: string) =>
  `${SUPPORT_ISSUES_URL}?q=${encodeURIComponent(
    `is:issue state:open label:"${getSupportLabel(domain)}"`,
  )}`;

/**
 * A provider built and maintained by a community member. A manifest without a
 * tier counts as core.
 */
export const isCommunityProvider = (manifest?: ProviderManifest): boolean =>
  manifest?.tier === ProviderTier.COMMUNITY;

/**
 * The link to the documentation of a provider, undefined when its manifest gives none
 * that can be opened.
 *
 * @param manifest The manifest of the provider.
 * @param community Whether it comes from the community; as its manifest says by default.
 */
export const getProviderDocumentationUrl = (
  manifest?: ProviderManifest,
  community: boolean = isCommunityProvider(manifest),
): string | undefined =>
  community
    ? getCommunityLinkUrl(manifest?.documentation)
    : getExternalLinkUrl(manifest?.documentation);

/**
 * The handles of the people who maintain a provider, in manifest order.
 */
export const getProviderMaintainers = (manifest: ProviderManifest): string[] =>
  manifest.codeowners.filter(
    (owner) => owner.toLowerCase() !== PROJECT_CODEOWNER,
  );

/** What a problem report in the support repository starts out with. */
export interface ProblemReportPrefill {
  // the problem in one line of English, the title after the provider name if there
  // is one; empty leaves that to the reporter
  summary: string;
  // the version of the server
  version: string;
  // details of the setup, in English
  details: string;
  // the problem in the reporter's own words, empty when they wrote none
  description?: string;
  // what an AI engine made of the problem, empty without one
  aiAnalysis?: string;
}

/**
 * The link to a new problem report with the given fields, shortened to a length
 * GitHub takes: the fields of SHORTENED_ISSUE_FIELDS are cut off in that order,
 * ending in "…", and left out when nothing of them fits.
 */
const fitIssueUrl = (params: URLSearchParams): string => {
  const url = () => `${SUPPORT_ISSUES_URL}/new?${params}`;
  for (const field of SHORTENED_ISSUE_FIELDS) {
    if (url().length <= MAX_ISSUE_URL_LENGTH) break;
    // by character, so a cut never splits one in two
    const characters = Array.from(params.get(field) ?? "");
    let fitting = 0;
    let tooLong = characters.length;
    // halve the range until the longest start of the field that fits is found
    while (fitting < tooLong) {
      const length = Math.ceil((fitting + tooLong) / 2);
      params.set(field, `${characters.slice(0, length).join("")}…`);
      if (url().length <= MAX_ISSUE_URL_LENGTH) fitting = length;
      else tooLong = length - 1;
    }
    if (fitting > 0) {
      params.set(field, `${characters.slice(0, fitting).join("")}…`);
    } else {
      params.delete(field);
    }
  }
  return url();
};

/**
 * Where to ask for help with a provider: the maintainer's own https support link
 * when the manifest has one, else the issues of the repository of one from the
 * community catalog, else a new problem report in the support repository. Without
 * a provider, a new problem report in the support repository about no provider in
 * particular.
 *
 * @param manifest - The manifest of the provider, undefined for none.
 * @param repositoryUrl - The repository of a provider from the community catalog.
 * @param prefill - What a new problem report in the support repository starts out
 * with; the other links take none.
 */
export const getProviderHelpUrl = (
  manifest: ProviderManifest | undefined,
  repositoryUrl?: string,
  prefill?: ProblemReportPrefill,
): string => {
  if (manifest?.support_url?.startsWith("https://"))
    return manifest.support_url;
  if (repositoryUrl) return `${repositoryUrl}/issues`;
  const summary = prefill?.summary ?? "";
  // GitHub applies labels only for reporters with triage rights; for everyone
  // else the support repository's triage workflow labels by the provider named
  // in the title
  const params = new URLSearchParams({
    template: SUPPORT_BUG_REPORT_TEMPLATE,
    labels: manifest ? `triage,${getSupportLabel(manifest.domain)}` : "triage",
    title: manifest ? `${manifest.name}: ${summary}` : summary,
  });
  // the fields of the issue form; how to reproduce it is left to the reporter's own
  // words, and so is what happened unless they described it already
  if (prefill) {
    params.set("version", prefill.version);
    if (prefill.description) params.set("what_happened", prefill.description);
    params.set("additional", prefill.details);
    if (prefill.aiAnalysis) params.set("ai_analysis", prefill.aiAnalysis);
  }
  return fitIssueUrl(params);
};

/**
 * A provider that ships with the server rather than one the user set up. The
 * manifest owns that flag, so a provider whose manifest is missing is not
 * claimed to be builtin.
 */
export const isBuiltinProvider = (manifest?: ProviderManifest): boolean =>
  manifest?.builtin === true;

/**
 * A plugin that lets an app play to Music Assistant, such as Spotify Connect or
 * the AirPlay receiver: its manifest says it provides audio sources. A provider
 * of another type that says so, such as a player provider for the line-ins of
 * its devices, is no such app.
 */
export const isAudioSourcePlugin = (manifest?: {
  type: ProviderType;
  provides?: readonly ProviderOffering[];
}): boolean =>
  manifest?.type === ProviderType.PLUGIN &&
  (manifest.provides?.includes(ProviderOffering.AUDIO_SOURCE) ?? false);

// what a plugin's manifest provides to be an AI service
const AI_SERVICE_OFFERINGS: readonly ProviderOffering[] = [
  ProviderOffering.AI,
  ProviderOffering.TTS,
];

/**
 * A plugin that brings AI or speech to Music Assistant, such as OpenAI
 * Compatible or OpenAI TTS: its manifest says it provides either.
 */
export const isAIServicePlugin = (manifest?: {
  type: ProviderType;
  provides?: readonly ProviderOffering[];
}): boolean =>
  manifest?.type === ProviderType.PLUGIN &&
  AI_SERVICE_OFFERINGS.some(
    (offering) => manifest.provides?.includes(offering) ?? false,
  );

/**
 * The name a provider instance goes by: the custom name set on its configuration,
 * then what the running instance calls itself, the default name the server gave
 * it and finally the name from the manifest. Empty when none of those is known,
 * so a caller can fall back on the domain or the instance id.
 */
export const providerDisplayName = (
  config: ProviderConfig,
  instance?: ProviderInstance,
  manifest?: ProviderManifest,
): string =>
  config.name || instance?.name || config.default_name || manifest?.name || "";

function getSupportLabel(domain: string): string {
  return PROVIDER_SUPPORT_LABELS[domain] ?? domain;
}
