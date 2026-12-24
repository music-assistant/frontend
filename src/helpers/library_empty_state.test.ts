import {
  ArtistType,
  type BackgroundTask,
  MediaType,
  ProviderFeature,
  type ProviderInstance,
  type ProviderManifest,
  ProviderOffering,
  ProviderType,
} from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { providerInstance } from "../../tests/fixtures/providerInstance";
import { providerManifest } from "../../tests/fixtures/providerManifest";
import {
  getBrowseTargets,
  getLibraryEmptyState,
  getLibrarySources,
  LIBRARY_PAGES,
  type LibraryMediaType,
  MAX_BROWSE_SOURCES,
} from "./library_empty_state";

const manifestsOf = (
  ...manifests: ProviderManifest[]
): Record<string, ProviderManifest> =>
  Object.fromEntries(manifests.map((manifest) => [manifest.domain, manifest]));

const browsable = (domain: string): ProviderInstance =>
  providerInstance({
    domain,
    supported_features: [ProviderFeature.BROWSE],
  });

// only what tells a sync task apart matters here
const syncTask = (providerInstance: string, mediaType: MediaType) =>
  ({
    metadata: { provider_instance: providerInstance, media_type: mediaType },
  }) as unknown as BackgroundTask;

describe("what an empty library page has to tell", () => {
  const radio = providerInstance({
    domain: "radiobrowser",
    is_streaming_provider: true,
  });
  const builtin = providerInstance({
    domain: "builtin",
    supported_features: [ProviderFeature.LIBRARY_RADIOS],
  });
  const manifests = manifestsOf(
    providerManifest({
      domain: "radiobrowser",
      provides: [ProviderOffering.RADIO],
    }),
    providerManifest({ domain: "builtin", builtin: true }),
  );

  it("has no sources without a source for the media type", () => {
    expect(
      getLibraryEmptyState(MediaType.RADIO, [builtin], manifests, []),
    ).toEqual({ kind: "no_sources", sources: [] });
  });

  it("has the sources that can fill the page", () => {
    expect(
      getLibraryEmptyState(MediaType.RADIO, [builtin, radio], manifests, []),
    ).toEqual({ kind: "sources", sources: [radio] });
  });

  it("is syncing while a source syncs the media type, whatever else there is", () => {
    const other = providerInstance({
      domain: "tunein",
      supported_features: [ProviderFeature.LIBRARY_RADIOS],
    });

    expect(
      getLibraryEmptyState(MediaType.RADIO, [radio, other], manifests, [
        syncTask(radio.instance_id, MediaType.RADIO),
      ]),
    ).toEqual({ kind: "syncing", sources: [radio] });
  });

  it("is not syncing for a sync of another media type or of the built-in source", () => {
    expect(
      getLibraryEmptyState(MediaType.RADIO, [builtin, radio], manifests, [
        syncTask(radio.instance_id, MediaType.PODCAST),
        syncTask(builtin.instance_id, MediaType.RADIO),
      ]),
    ).toEqual({ kind: "sources", sources: [radio] });
  });
});

describe("the sources of a library page", () => {
  it.each(Object.keys(LIBRARY_PAGES) as LibraryMediaType[])(
    "counts a streaming source whose manifest names %s",
    (mediaType) => {
      const provider = providerInstance({
        domain: "catalog",
        is_streaming_provider: true,
        supported_artist_types: [ArtistType.SINGER],
      });
      const manifests = manifestsOf(
        providerManifest({
          domain: "catalog",
          provides: [LIBRARY_PAGES[mediaType].offering],
        }),
      );

      expect(getLibrarySources(mediaType, [provider], manifests)).toEqual([
        provider,
      ]);
    },
  );

  it("counts a source that syncs a library its manifest does not name", () => {
    const provider = providerInstance({
      domain: "spotify",
      is_streaming_provider: true,
      supported_features: [ProviderFeature.LIBRARY_AUDIOBOOKS],
    });
    const manifests = manifestsOf(
      providerManifest({
        domain: "spotify",
        provides: [ProviderOffering.TRACK],
      }),
    );

    expect(
      getLibrarySources(MediaType.AUDIOBOOK, [provider], manifests),
    ).toEqual([provider]);
  });

  it("counts a source for your own files for what it is set up for only", () => {
    const provider = providerInstance({
      domain: "filesystem_local",
      is_streaming_provider: false,
      supported_features: [ProviderFeature.LIBRARY_AUDIOBOOKS],
    });
    const manifests = manifestsOf(
      providerManifest({
        domain: "filesystem_local",
        provides: [
          ProviderOffering.TRACK,
          ProviderOffering.AUDIOBOOK,
          ProviderOffering.PODCAST,
        ],
      }),
    );

    expect(
      getLibrarySources(MediaType.AUDIOBOOK, [provider], manifests),
    ).toEqual([provider]);
    expect(getLibrarySources(MediaType.TRACK, [provider], manifests)).toEqual(
      [],
    );
    expect(getLibrarySources(MediaType.PODCAST, [provider], manifests)).toEqual(
      [],
    );
  });

  it("leaves out a source that offers other media types only", () => {
    const provider = providerInstance({
      domain: "radiobrowser",
      is_streaming_provider: true,
    });
    const manifests = manifestsOf(
      providerManifest({
        domain: "radiobrowser",
        provides: [ProviderOffering.RADIO],
      }),
    );

    expect(getLibrarySources(MediaType.PODCAST, [provider], manifests)).toEqual(
      [],
    );
  });

  it("leaves out the built-in source", () => {
    const provider = providerInstance({
      domain: "builtin",
      supported_features: [
        ProviderFeature.LIBRARY_RADIOS,
        ProviderFeature.BROWSE,
      ],
    });
    const manifests = manifestsOf(
      providerManifest({ domain: "builtin", builtin: true }),
    );

    expect(getLibrarySources(MediaType.RADIO, [provider], manifests)).toEqual(
      [],
    );
  });

  it("leaves out a provider that is not a music source", () => {
    const provider = providerInstance({
      type: ProviderType.PLUGIN,
      domain: "plugin",
    });
    const manifests = manifestsOf(
      providerManifest({
        type: ProviderType.PLUGIN,
        domain: "plugin",
        provides: [ProviderOffering.RADIO],
      }),
    );

    expect(getLibrarySources(MediaType.RADIO, [provider], manifests)).toEqual(
      [],
    );
  });

  it("leaves a source of authors and narrators out of the artists", () => {
    const provider = providerInstance({
      domain: "audiobookshelf",
      supported_features: [ProviderFeature.LIBRARY_ARTISTS],
      supported_artist_types: [ArtistType.AUTHOR, ArtistType.NARRATOR],
    });

    expect(getLibrarySources(MediaType.ARTIST, [provider], {})).toEqual([]);
  });

  it("counts a source that is unavailable right now", () => {
    const provider = providerInstance({
      domain: "radiobrowser",
      available: false,
      supported_features: [ProviderFeature.LIBRARY_RADIOS],
    });

    expect(getLibrarySources(MediaType.RADIO, [provider], {})).toEqual([
      provider,
    ]);
  });
});

describe("where to browse the sources of a library page", () => {
  it("opens each source at its own level", () => {
    const sources = [browsable("bbc_sounds"), browsable("radiobrowser")];

    expect(getBrowseTargets(sources)).toEqual([
      {
        provider: sources[0],
        route: { name: "browse", query: { path: "bbc_sounds--1://" } },
      },
      {
        provider: sources[1],
        route: { name: "browse", query: { path: "radiobrowser--1://" } },
      },
    ]);
  });

  it("skips a source that cannot be browsed or is unavailable", () => {
    const sources = [
      providerInstance({ domain: "no_browse" }),
      providerInstance({
        domain: "offline",
        available: false,
        supported_features: [ProviderFeature.BROWSE],
      }),
    ];

    expect(getBrowseTargets(sources)).toEqual([]);
  });

  it("opens the browse root once there are too many sources to list", () => {
    const sources = Array.from({ length: MAX_BROWSE_SOURCES + 1 }, (_, index) =>
      browsable(`source_${index}`),
    );

    expect(getBrowseTargets(sources)).toEqual([{ route: { name: "browse" } }]);
  });
});
