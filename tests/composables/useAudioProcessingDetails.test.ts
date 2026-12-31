import { mount } from "@vue/test-utils";
import { File as FileIcon, Merge, Split } from "@lucide/vue";
import { defineComponent, h, nextTick, ref } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildAudioProcessingDetailsDisplay,
  type AudioProcessingDetailsDependencies,
  useAudioProcessingDetails,
} from "@/composables/useAudioProcessingDetails";
import { $t, i18n, switchLocale } from "@/plugins/i18n";
import type { MusicAssistantApi } from "@/plugins/api";
import {
  AudioChannel,
  type AudioFormat,
  type AudioProcessingChain,
  AudioQuality,
  ContentType,
  CrossfadeMode,
  type DSPFilter,
  DSPFilterType,
  DSPState,
  type ItemMapping,
  MediaType,
  SpatialFormat,
  type StreamDetails,
  VolumeNormalizationMode,
} from "@/plugins/api/interfaces";
import {
  audioDSPDetails,
  audioFidelity,
  audioNormalizationDetails,
  audioOutputDetails,
  audioProcessingChain,
  audioQueueProcessing,
} from "../fixtures/audioProcessing";
import { audioFormat } from "../fixtures/audioFormat";
import { itemMapping } from "../fixtures/itemMapping";
import { outputProtocol } from "../fixtures/outputProtocol";
import { streamDetails } from "../fixtures/streamDetails";

vi.mock("@/plugins/api", async () => {
  const { providerManifest } = await import("../fixtures/providerManifest");
  return {
    default: {
      getProviderName: vi.fn<MusicAssistantApi["getProviderName"]>(),
      getProviderManifest: vi.fn<MusicAssistantApi["getProviderManifest"]>(
        (providerId: string) => providerManifest({ domain: providerId }),
      ),
      players: {},
    },
  };
});

vi.mock("@/composables/useDSPPresets", () => ({
  useDSPPresets: () => ({
    getPresetName: vi.fn(),
  }),
}));
vi.mock("@/composables/useDSPIRs", () => ({
  useDSPIRs: () => ({
    getIRName: vi.fn(),
  }),
}));

const presetNames = new Map<string, string>();
const irNames = new Map<string, string>();
const dependencies: AudioProcessingDetailsDependencies = {
  translate: (key, values) => (values ? $t(key, values) : $t(key)),
  locale: "en-US",
  getProviderName: () => "Test provider",
  getProviderDomain: (providerId) => providerId.split("--", 1)[0],
  getPresetName: (presetId) =>
    presetId ? presetNames.get(presetId) : undefined,
  getIRName: (irId) => (irId ? irNames.get(irId) : undefined),
  getPlayerName: (player) => player.name,
  players: makePlayers(),
  canOpenSettings: true,
  expertMode: false,
  loadDSPConfig: vi.fn(),
};

beforeEach(() => {
  i18n.global.locale.value = "en";
  dependencies.locale = "en-US";
  dependencies.players = makePlayers();
  dependencies.getPlayerName = (player) => player.name;
  dependencies.canOpenSettings = true;
  dependencies.expertMode = false;
  vi.mocked(dependencies.loadDSPConfig).mockReset();
  presetNames.clear();
  presetNames.set("preset-1", "Living room");
  irNames.clear();
  irNames.set("ir-1", "Living room correction");
});

describe("buildAudioProcessingDetailsDisplay", () => {
  it("uses provider and file icons for the input path", () => {
    const display = buildDisplay({});

    expect(display.inputStages[0]).toMatchObject({
      title: "Test provider",
      providerIconDomain: "test--instance",
    });
    expect(display.inputStages[1]).toMatchObject({
      title: "Lossless, compressed",
      icon: FileIcon,
    });
    expect(display.inputStages[0].subtitleParts).toBeUndefined();
    expect(display.inputStages[0].subtitleLink).toBeUndefined();
  });

  it.each([
    [MediaType.ALBUM, "Album"],
    [MediaType.PLAYLIST, "Playlist"],
  ])(
    "names the %s the track was played from under its source",
    (mediaType, label) => {
      const container = itemMapping({
        item_id: "7",
        provider: "tidal--1",
        media_type: mediaType,
        name: "Road Trip",
      });

      const display = buildDisplay(
        {},
        makeFormat(),
        undefined,
        undefined,
        container,
      );

      expect(display.inputStages[0]).toMatchObject({
        title: "Test provider",
        subtitleParts: ["Playing from Road Trip", label],
        subtitleLink: {
          to: {
            name: mediaType,
            params: { provider: "tidal--1", itemId: "7" },
          },
          label: "Open Road Trip",
        },
      });
    },
  );

  it("names a folder the track was played from without a link", () => {
    const container = itemMapping({
      item_id: "Late Night Mix",
      provider: "filesystem_local--1",
      media_type: MediaType.FOLDER,
      name: "Late Night Mix",
    });

    const stage = buildDisplay(
      {},
      makeFormat(),
      undefined,
      undefined,
      container,
    ).inputStages[0];

    expect(stage.subtitleParts).toEqual([
      "Playing from Late Night Mix",
      "Folder",
    ]);
    expect(stage.subtitleLink).toBeUndefined();
  });

  it.each([
    ContentType.FLAC,
    ContentType.PCM_F32LE,
    ContentType.ADPCM_IMA,
    ContentType.DSD_MSBF,
    ContentType.WAVPACK,
  ])("uses the generic file icon for %s", (contentType) => {
    const format = makeFormat({
      content_type: contentType,
      codec_type: contentType,
    });
    const display = buildDisplay(
      {
        outputs: [
          audioOutputDetails({ player_ids: ["office"], output_format: format }),
        ],
      },
      format,
    );

    expect(display.inputStages[1]).toMatchObject({ icon: FileIcon });
    expect(display.outputPaths[0].stages.at(-1)).toMatchObject({
      icon: FileIcon,
    });
  });

  it("uses the native player provider for direct output", () => {
    const destination = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["office"],
          output_format: makeFormat(),
        }),
      ],
    }).outputPaths[0].destination;

    expect(destination).toMatchObject({
      title: "Office",
      providerIconDomain: "squeezelite",
    });
  });

  it.each(["airplay", "sendspin", "snapcast", "msx_bridge"])(
    "uses the exact active %s protocol domain",
    (protocolDomain) => {
      const protocolId = `${protocolDomain}-kitchen`;
      dependencies.players.kitchen.active_output_protocol = protocolId;
      dependencies.players.kitchen.output_protocols = [
        outputProtocol({
          output_protocol_id: protocolId,
          protocol_domain: protocolDomain,
        }),
      ];

      const destination = buildDisplay({
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: makeFormat(),
          }),
        ],
      }).outputPaths[0].destination;

      expect(destination).toMatchObject({
        title: "Kitchen",
        providerIconDomain: protocolDomain,
      });
    },
  );

  it("resolves older protocol IDs to one visible parent", () => {
    const destination = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["airplay-kitchen", "kitchen"],
          output_format: makeFormat(),
        }),
      ],
    }).outputPaths[0].destination;

    expect(destination).toMatchObject({
      title: "Kitchen",
      providerIconDomain: "airplay",
    });
    expect(destination.details).toBeUndefined();
  });

  it("never falls back to the base provider for an unresolved active protocol", () => {
    dependencies.players.kitchen.active_output_protocol = "missing-protocol";
    dependencies.players.kitchen.output_protocols = [];
    dependencies.players["missing-protocol"] = {
      player_id: "missing-protocol",
      name: "Unrelated protocol player",
      provider: "snapcast--other",
      active_output_protocol: null,
      output_protocols: [],
    };

    const destination = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          output_format: makeFormat(),
        }),
      ],
    }).outputPaths[0].destination;

    expect(destination).toHaveProperty("icon");
    expect(destination).not.toHaveProperty("providerIconDomain");
  });

  it.each(["snapcast", "msx_bridge"])(
    "uses a visible %s destination provider without a parent mapping",
    (providerDomain) => {
      const playerId = `${providerDomain}-room`;
      dependencies.players.kitchen.output_protocols = [];
      dependencies.players[playerId] = {
        player_id: playerId,
        name: "Visible destination",
        provider: `${providerDomain}--main`,
        active_output_protocol: null,
        output_protocols: [],
      };

      const destination = buildDisplay({
        outputs: [
          audioOutputDetails({
            player_ids: [playerId],
            output_format: makeFormat(),
          }),
        ],
      }).outputPaths[0].destination;

      expect(destination).toMatchObject({
        title: "Visible destination",
        providerIconDomain: providerDomain,
      });
    },
  );

  it("names the destination with the injected player name", () => {
    dependencies.getPlayerName = (player) => `Shown ${player.name}`;

    const destination = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["office"],
          output_format: makeFormat(),
        }),
      ],
    }).outputPaths[0].destination;

    expect(destination.title).toBe("Shown Office");
  });

  it("keeps a missing protocol ID generic without an exact parent mapping", () => {
    dependencies.players.kitchen.output_protocols = [];

    const destination = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["airplay-kitchen"],
          output_format: makeFormat(),
        }),
      ],
    }).outputPaths[0].destination;

    expect(destination.title).toBe("Destination airplay-kitchen");
    expect(destination).toHaveProperty("icon");
    expect(destination).not.toHaveProperty("providerIconDomain");
  });

  it("uses a provider icon only for grouped destinations on one domain", () => {
    dependencies.players.kitchen.active_output_protocol = "native";
    dependencies.players.office.provider = "sonos--office";
    let destination = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen", "office"],
          output_format: makeFormat(),
        }),
      ],
    }).outputPaths[0].destination;
    expect(destination).toMatchObject({ providerIconDomain: "sonos" });

    dependencies.players.office.provider = "squeezelite--office";
    destination = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen", "office"],
          output_format: makeFormat(),
        }),
      ],
    }).outputPaths[0].destination;
    expect(destination).toHaveProperty("icon");
    expect(destination).not.toHaveProperty("providerIconDomain");
  });

  it("uses a shared active protocol icon for grouped output", () => {
    dependencies.players.office.active_output_protocol = "airplay-office";
    dependencies.players.office.output_protocols = [
      outputProtocol({ output_protocol_id: "airplay-office" }),
    ];
    let destination = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen", "office"],
          output_format: makeFormat(),
        }),
      ],
    }).outputPaths[0].destination;
    expect(destination).toMatchObject({ providerIconDomain: "airplay" });

    dependencies.players.office.output_protocols[0].protocol_domain =
      "snapcast";
    destination = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen", "office"],
          output_format: makeFormat(),
        }),
      ],
    }).outputPaths[0].destination;
    expect(destination).toHaveProperty("icon");
    expect(destination).not.toHaveProperty("providerIconDomain");
  });

  it("distinguishes direct paths from floating-point headroom", () => {
    const sourceFormat = makeFormat({
      sample_rate: 44100,
      bit_depth: 16,
    });
    const direct = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          pcm_format: makeFormat({
            content_type: ContentType.PCM_S16LE,
            codec_type: ContentType.PCM_S16LE,
            sample_rate: 44100,
            bit_depth: 16,
          }),
        }),
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: sourceFormat,
            fidelity: audioFidelity({ bit_perfect: true }),
          }),
        ],
      },
      sourceFormat,
    );
    expect(direct.processingStages.map((stage) => stage.title)).toEqual([
      "Direct signal path",
    ]);

    const headroom = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          pcm_format: makeFormat({
            content_type: ContentType.PCM_F32LE,
            codec_type: ContentType.PCM_F32LE,
            sample_rate: 48000,
            bit_depth: 32,
          }),
          normalization: audioNormalizationDetails({
            mode: VolumeNormalizationMode.DYNAMIC,
          }),
        }),
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: sourceFormat,
            fidelity: audioFidelity({ bit_perfect: false }),
          }),
        ],
      },
      sourceFormat,
    );
    expect(headroom.processingStages.map((stage) => stage.title)).toEqual([
      "Processing headroom",
      "Volume normalization",
    ]);
    expect(headroom.processingStages[0].subtitleParts).toEqual([
      "32-bit float PCM",
    ]);
  });

  it("uses codec-aware fidelity wording", () => {
    const lossy = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          output_format: makeFormat({
            content_type: ContentType.M4A,
            codec_type: ContentType.AAC,
          }),
          fidelity: audioFidelity({ bit_perfect: false }),
        }),
      ],
    });
    expect(lossy.outputPaths[0].stages.at(-1)?.details).toContain(
      "The output is encoded with a lossy codec. This is not bit-perfect and may reduce sound quality.",
    );

    const lossless = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          output_format: makeFormat(),
          fidelity: audioFidelity({ bit_perfect: false }),
        }),
      ],
    });
    expect(lossless.outputPaths[0].stages.at(-1)?.details).toContain(
      "Audio processing or lossless format conversion changed the audio samples. This is not bit-perfect, but should not cause an audible loss of quality.",
    );
  });

  it("links the DSP rows of a single-speaker output to its DSP settings", () => {
    const display = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["airplay-kitchen"],
          dsp: audioDSPDetails({
            state: DSPState.ENABLED,
            preset_id: "preset-1",
          }),
          output_format: makeFormat(),
        }),
      ],
    });
    const dspStages = display.outputPaths[0].stages.filter((stage) =>
      stage.key.startsWith("dsp-"),
    );

    expect(dspStages).toHaveLength(2);
    for (const stage of dspStages) {
      expect(stage.link).toEqual({
        to: { name: "editplayerdsp", params: { playerId: "kitchen" } },
        label: "Open DSP settings",
      });
    }
  });

  it.each([
    [DSPState.ENABLED, "editplayerdsp"],
    // the limiter behind a room correction is none of the filters on the DSP page
    [DSPState.DISABLED, undefined],
  ])("links the filters of a %s DSP to %s", (state, page) => {
    const display = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["airplay-kitchen"],
          dsp: audioDSPDetails({
            state,
            room_correction_name: "Sofa",
            loudness_bass_db: 3,
            filters: [
              {
                type: DSPFilterType.SAFETY_LIMITER,
                enabled: true,
                ceiling: 0,
              },
            ],
          }),
          output_format: makeFormat(),
        }),
      ],
    });
    const linkOf = (key: string) =>
      display.outputPaths[0].stages.find((stage) => stage.key === key)!.link
        ?.to;
    const target = page && { name: page, params: { playerId: "kitchen" } };

    expect(linkOf("dsp-filter-0-0")).toEqual(target);
    expect(linkOf("dsp-loudness-0")).toEqual(target);
    expect(linkOf("dsp-room-correction-0")).toEqual({
      name: "playerroomcorrection",
      params: { playerId: "kitchen" },
    });
  });

  describe("a filter row's link", () => {
    const peq = (preamp: number): DSPFilter => ({
      type: DSPFilterType.PARAMETRIC_EQ,
      enabled: true,
      preamp,
      per_channel_preamp: {},
      bands: [],
    });
    const hiddenFilters: DSPFilter[] = [
      { type: DSPFilterType.BALANCE, enabled: true, balance: 0 },
      { type: DSPFilterType.GAIN, enabled: false, gain: 3 },
    ];
    const dspPage = (stage?: string) => ({
      name: "editplayerdsp",
      params: { playerId: "kitchen" },
      ...(stage === undefined ? {} : { query: { stage } }),
    });

    // the link of each shown filter, with the player's config holding `config`
    function filterLinks(shown: DSPFilter[], config: DSPFilter[]) {
      vi.mocked(dependencies.loadDSPConfig).mockResolvedValue({
        enabled: true,
        filters: config,
        input_gain: 0,
        output_gain: 0,
      });
      const display = buildDisplay({
        outputs: [
          audioOutputDetails({
            player_ids: ["airplay-kitchen"],
            dsp: audioDSPDetails({ state: DSPState.ENABLED, filters: shown }),
            output_format: makeFormat(),
          }),
        ],
      });
      return display.outputPaths[0].stages
        .filter((stage) => stage.key.startsWith("dsp-filter-"))
        .map((stage) => stage.link!);
    }

    it("opens the filter past the ones the signal path leaves out", async () => {
      const [link] = filterLinks([peq(-2)], [...hiddenFilters, peq(-2)]);

      expect(link.to).toEqual(dspPage());
      expect(await link.resolve?.()).toEqual(dspPage("2"));
      expect(dependencies.loadDSPConfig).toHaveBeenCalledWith("kitchen");
    });

    it("opens the same occurrence of identical filters", async () => {
      const links = filterLinks(
        [peq(-2), peq(-2)],
        [peq(-2), ...hiddenFilters, peq(-2)],
      );

      expect(await links[0].resolve?.()).toEqual(dspPage("0"));
      expect(await links[1].resolve?.()).toEqual(dspPage("3"));
    });

    it("opens the default stage when the filter has changed", async () => {
      const [link] = filterLinks([peq(-2)], [peq(-5)]);

      expect(await link.resolve?.()).toEqual(dspPage());
    });

    it("opens the default stage when the config fails to load", async () => {
      const [link] = filterLinks([peq(-2)], [peq(-2)]);
      vi.mocked(dependencies.loadDSPConfig).mockRejectedValue(new Error());

      expect(await link.resolve?.()).toEqual(dspPage());
    });

    it("opens the loudness filter the signal path leaves out", async () => {
      vi.mocked(dependencies.loadDSPConfig).mockResolvedValue({
        enabled: true,
        filters: [
          peq(-2),
          { type: DSPFilterType.LOUDNESS, enabled: true, reference_volume: 40 },
        ],
        input_gain: 0,
        output_gain: 0,
      });
      const display = buildDisplay({
        outputs: [
          audioOutputDetails({
            player_ids: ["airplay-kitchen"],
            dsp: audioDSPDetails({
              state: DSPState.ENABLED,
              filters: [peq(-2)],
              loudness_bass_db: 3,
            }),
            output_format: makeFormat(),
          }),
        ],
      });
      const link = display.outputPaths[0].stages.find(
        (stage) => stage.key === "dsp-loudness-0",
      )!.link!;

      expect(await link.resolve?.()).toEqual(dspPage("1"));
    });

    it("opens the speaker distance filter, not loudness, from the speaker delays", async () => {
      vi.mocked(dependencies.loadDSPConfig).mockResolvedValue({
        enabled: true,
        filters: [
          peq(-2),
          { type: DSPFilterType.LOUDNESS, enabled: true, reference_volume: 40 },
          {
            type: DSPFilterType.SPEAKER_DISTANCE,
            enabled: true,
            distances: { FL: 3 },
          },
        ],
        input_gain: 0,
        output_gain: 0,
      });
      const display = buildDisplay({
        outputs: [
          audioOutputDetails({
            player_ids: ["airplay-kitchen"],
            dsp: audioDSPDetails({
              state: DSPState.ENABLED,
              filters: [peq(-2)],
              loudness_bass_db: 3,
              speaker_delays_ms: { FR: 2.9 },
            }),
            output_format: makeFormat(),
          }),
        ],
      });
      const linkOf = (key: string) =>
        display.outputPaths[0].stages.find((stage) => stage.key === key)!.link!;

      expect(await linkOf("dsp-speaker-distance-0").resolve?.()).toEqual(
        dspPage("2"),
      );
      expect(await linkOf("dsp-loudness-0").resolve?.()).toEqual(dspPage("1"));
    });
  });

  it("does not link the DSP rows of an output to several speakers", () => {
    const display = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["airplay-kitchen", "office"],
          dsp: audioDSPDetails({
            state: DSPState.ENABLED,
            preset_id: "preset-1",
          }),
          output_format: makeFormat(),
        }),
      ],
    });

    expect(
      display.outputPaths[0].stages.some((stage) => stage.link !== undefined),
    ).toBe(false);
  });

  it.each([
    ["the queue", "queue-1", true],
    ["a live source", undefined, false],
  ])("links normalization and crossfade for %s", (_label, queueId, linked) => {
    const display = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          normalization: audioNormalizationDetails({
            mode: VolumeNormalizationMode.DYNAMIC,
          }),
        }),
      },
      makeFormat(),
      CrossfadeMode.STANDARD_CROSSFADE,
      queueId,
    );
    const expected = linked
      ? {
          to: { name: "editqueue", params: { queueId: "queue-1" } },
          label: "Open playback settings",
        }
      : undefined;

    for (const key of ["normalization", "crossfade"]) {
      expect(
        display.processingStages.find((stage) => stage.key === key)?.link,
      ).toEqual(expected);
    }
  });

  it("links nothing for a user who may not open settings", () => {
    dependencies.canOpenSettings = false;
    const display = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          normalization: audioNormalizationDetails({
            mode: VolumeNormalizationMode.DYNAMIC,
          }),
        }),
        outputs: [
          audioOutputDetails({
            player_ids: ["airplay-kitchen"],
            dsp: audioDSPDetails({
              state: DSPState.ENABLED,
              room_correction_name: "Sofa",
            }),
            output_format: makeFormat(),
          }),
        ],
      },
      makeFormat(),
      CrossfadeMode.STANDARD_CROSSFADE,
      "queue-1",
    );
    const stages = [
      ...display.processingStages,
      ...display.outputPaths[0].stages,
    ];

    expect(stages.some((stage) => stage.link !== undefined)).toBe(false);
    expect(display.outputPaths[0].destination.title).toBe("Kitchen");
  });

  it("resolves presets and protocol-parent destinations", () => {
    const chain: Partial<AudioProcessingChain> = {
      input_fidelity: audioFidelity({ quality: AudioQuality.LOSSLESS }),
      outputs: [
        audioOutputDetails({
          player_ids: ["airplay-kitchen", "office"],
          dsp: audioDSPDetails({
            state: DSPState.ENABLED,
            preset_id: "preset-1",
          }),
          output_format: makeFormat(),
        }),
      ],
    };
    const display = buildDisplay(chain);
    expect(display.outputPaths[0].stages[1].title).toBe("Living room");
    expect(display.outputPaths[0].destination).toMatchObject({
      title: "Kitchen +1",
      details: ["Kitchen", "Office"],
    });

    presetNames.set("preset-1", "Cinema");
    expect(buildDisplay(chain).outputPaths[0].stages[1].title).toBe("Cinema");
  });

  it.each([
    [AudioChannel.ALL, "Mixed to mono", Merge],
    [AudioChannel.FL, "Source channel: Left", Split],
    [AudioChannel.FR, "Source channel: Right", Split],
  ])(
    "pairs source channel %s with its own title and icon",
    (sourceChannel, title, icon) => {
      const display = buildDisplay({
        outputs: [
          audioOutputDetails({
            player_ids: ["office"],
            source_channel: sourceChannel,
            output_format: makeFormat(),
          }),
        ],
      });

      expect(
        display.outputPaths[0].stages.find((stage) =>
          stage.key.startsWith("source-channel-"),
        ),
      ).toMatchObject({ title, icon });
    },
  );

  it.each([CrossfadeMode.UNKNOWN, "future_crossfade" as CrossfadeMode])(
    "keeps %s crossfade in headroom reasons",
    (crossfadeMode) => {
      const display = buildDisplay({
        queue_processing: audioQueueProcessing({
          pcm_format: makeFormat({
            content_type: ContentType.PCM_F32LE,
            codec_type: ContentType.PCM_F32LE,
            bit_depth: 32,
          }),
          crossfade_mode: crossfadeMode,
        }),
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: makeFormat(),
            fidelity: audioFidelity({ bit_perfect: false }),
          }),
        ],
      });

      expect(
        display.processingStages.find((stage) => stage.key === "crossfade"),
      ).toMatchObject({
        title: "Crossfade",
        subtitleParts: ["Unknown"],
      });
      expect(display.processingStages[0].details).toContain(
        "Floating-point headroom is available for: Crossfade.",
      );
    },
  );

  it("excludes disabled crossfade from headroom reasons", () => {
    const display = buildDisplay({
      queue_processing: audioQueueProcessing({
        pcm_format: makeFormat({
          content_type: ContentType.PCM_F32LE,
          codec_type: ContentType.PCM_F32LE,
          bit_depth: 32,
        }),
        crossfade_mode: CrossfadeMode.DISABLED,
      }),
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          output_format: makeFormat(),
          fidelity: audioFidelity({ bit_perfect: false }),
        }),
      ],
    });

    expect(display.processingStages).toHaveLength(1);
    expect(display.processingStages[0].details).not.toContain(
      "Floating-point headroom is available for: Crossfade.",
    );
  });

  it.each([
    [CrossfadeMode.SMART_CROSSFADE, "Smart"],
    [CrossfadeMode.STANDARD_CROSSFADE, "Standard"],
  ])(
    "shows %s crossfade intent before a transition is reported",
    (crossfadeIntent, label) => {
      const display = buildDisplay(
        {
          queue_processing: audioQueueProcessing({
            crossfade_mode: CrossfadeMode.DISABLED,
          }),
        },
        makeFormat(),
        crossfadeIntent,
      );

      expect(
        display.processingStages.find((stage) => stage.key === "crossfade"),
      ).toMatchObject({
        title: "Crossfade",
        subtitleParts: [label],
      });
    },
  );

  it("shows a reported voice-over whatever the crossfade intent", () => {
    const display = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          crossfade_mode: CrossfadeMode.VOICE_OVER,
        }),
      },
      makeFormat(),
      CrossfadeMode.DISABLED,
    );

    expect(
      display.processingStages.find((stage) => stage.key === "crossfade"),
    ).toMatchObject({
      title: "Crossfade",
      subtitleParts: ["Voice-over, music ducked under it"],
    });
  });

  it("prefers crossfade intent over the reported fallback mode", () => {
    const display = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          crossfade_mode: CrossfadeMode.STANDARD_CROSSFADE,
        }),
      },
      makeFormat(),
      CrossfadeMode.SMART_CROSSFADE,
    );

    expect(
      display.processingStages.find((stage) => stage.key === "crossfade"),
    ).toMatchObject({
      title: "Crossfade",
      subtitleParts: ["Smart"],
    });
  });

  it("shows a passed-through stream as a direct path without the queue's crossfade", () => {
    const display = buildDisplay(
      makePassthroughChain(),
      makePassthroughSourceFormat(),
      CrossfadeMode.STANDARD_CROSSFADE,
    );

    expect(display.processingStages).toMatchObject([
      {
        key: "pcm-format",
        title: "Direct signal path",
        details: [
          "Audio passes through queue processing unchanged.",
          "Music Assistant applies no volume normalization, crossfade, playback speed adjustment, or audio overlay.",
        ],
      },
    ]);
  });

  it.each([null, false])(
    "claims no direct path without an internal format when an output has bit-perfect %s",
    (bitPerfect) => {
      const chain = makePassthroughChain();
      chain.outputs.push(
        audioOutputDetails({
          player_ids: ["kitchen"],
          output_format: makeFormat(),
          fidelity: audioFidelity({ bit_perfect: bitPerfect }),
        }),
      );

      expect(
        buildDisplay(chain, makePassthroughSourceFormat()).processingStages,
      ).toEqual([]);
    },
  );

  it("keeps the path direct when the source handled the processing", () => {
    const sourceFormat = makeFormat({ sample_rate: 44100, bit_depth: 16 });
    const display = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          pcm_format: makeFormat({
            content_type: ContentType.PCM_S16LE,
            codec_type: ContentType.PCM_S16LE,
            sample_rate: 44100,
            bit_depth: 16,
          }),
          normalization: audioNormalizationDetails({
            mode: VolumeNormalizationMode.SOURCE,
          }),
          crossfade_mode: CrossfadeMode.SOURCE,
        }),
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: sourceFormat,
            fidelity: audioFidelity({ bit_perfect: true }),
          }),
        ],
      },
      sourceFormat,
      CrossfadeMode.SMART_CROSSFADE,
    );

    // both steps are reported, but neither is ours, so the shared path stays direct
    expect(display.processingStages.map((stage) => stage.title)).toEqual([
      "Direct signal path",
      "Volume normalization",
      "Crossfade",
    ]);
    const normalization = display.processingStages[1];
    expect(normalization.subtitleParts).toEqual(["Applied by Test provider"]);
    expect(display.processingStages[2].subtitleParts).toEqual([
      "Applied by Test provider",
    ]);
    // our target and measurement describe neither, so there is nothing to list
    expect(normalization.details).toEqual([]);
  });

  it("still reports a transform of ours alongside a source-handled one", () => {
    const sourceFormat = makeFormat({ sample_rate: 44100, bit_depth: 16 });
    const display = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          pcm_format: makeFormat({
            content_type: ContentType.PCM_S16LE,
            codec_type: ContentType.PCM_S16LE,
            sample_rate: 44100,
            bit_depth: 16,
          }),
          normalization: audioNormalizationDetails({
            mode: VolumeNormalizationMode.SOURCE,
          }),
          playback_speed: 1.25,
        }),
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: sourceFormat,
            fidelity: audioFidelity({ bit_perfect: true }),
          }),
        ],
      },
      sourceFormat,
    );

    // the speed change is ours, so the path is no longer direct
    expect(display.processingStages.map((stage) => stage.title)).toEqual([
      "Volume normalization",
      "Playback speed: 1.25x",
    ]);
  });

  it("lets a normalization of ours suppress the direct path", () => {
    const sourceFormat = makeFormat({ sample_rate: 44100, bit_depth: 16 });
    const display = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          pcm_format: makeFormat({
            content_type: ContentType.PCM_S16LE,
            codec_type: ContentType.PCM_S16LE,
            sample_rate: 44100,
            bit_depth: 16,
          }),
          normalization: audioNormalizationDetails({
            mode: VolumeNormalizationMode.MEASUREMENT_ONLY,
          }),
        }),
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: sourceFormat,
            fidelity: audioFidelity({ bit_perfect: true }),
          }),
        ],
      },
      sourceFormat,
    );

    expect(display.processingStages.map((stage) => stage.title)).not.toContain(
      "Direct signal path",
    );
  });

  it("does not call a provider's own wider handoff an internal conversion", () => {
    // a Spotify soloist stream: a 24-bit tier decoded upstream and handed over as
    // 32-bit PCM, so Music Assistant received the wider container rather than made it
    const sourceFormat = makeFormat({
      content_type: ContentType.FLAC,
      codec_type: ContentType.FLAC,
      sample_rate: 44100,
      bit_depth: 24,
    });
    const display = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          pcm_format: makeFormat({
            content_type: ContentType.PCM_S32LE,
            codec_type: ContentType.PCM_S32LE,
            sample_rate: 44100,
            bit_depth: 32,
          }),
        }),
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: sourceFormat,
            fidelity: audioFidelity({ bit_perfect: true }),
          }),
        ],
      },
      sourceFormat,
    );

    expect(display.processingStages.map((stage) => stage.title)).toEqual([
      "Direct signal path",
    ]);
  });

  it("still reports an internal format that narrows the source", () => {
    const sourceFormat = makeFormat({
      content_type: ContentType.FLAC,
      codec_type: ContentType.FLAC,
      sample_rate: 44100,
      bit_depth: 24,
    });
    const display = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          pcm_format: makeFormat({
            content_type: ContentType.PCM_S16LE,
            codec_type: ContentType.PCM_S16LE,
            sample_rate: 44100,
            bit_depth: 16,
          }),
        }),
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: sourceFormat,
            fidelity: audioFidelity({ bit_perfect: false }),
          }),
        ],
      },
      sourceFormat,
    );

    expect(display.processingStages.map((stage) => stage.title)).toEqual([
      "Internal format conversion",
    ]);
  });

  it("does not contradict itself when only the source processed the audio", () => {
    const sourceFormat = makeFormat({ sample_rate: 44100, bit_depth: 16 });
    const display = buildDisplay(
      {
        queue_processing: audioQueueProcessing({
          pcm_format: makeFormat({
            content_type: ContentType.PCM_S16LE,
            codec_type: ContentType.PCM_S16LE,
            sample_rate: 44100,
            bit_depth: 16,
          }),
          normalization: audioNormalizationDetails({
            mode: VolumeNormalizationMode.SOURCE,
          }),
          crossfade_mode: CrossfadeMode.SOURCE,
        }),
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: sourceFormat,
            // an output that is not bit-perfect takes the other half of the fork
            fidelity: audioFidelity({ bit_perfect: false }),
          }),
        ],
      },
      sourceFormat,
    );

    const context = display.processingStages[0];
    expect(context.title).toBe("No shared transforms reported");
    // the panel lists the source's two steps two rows below, so this line has to
    // speak for us rather than for the processing model as a whole
    expect(context.details).toContain(
      "Music Assistant applies no normalization, crossfade, playback speed adjustment, or audio overlay.",
    );
  });

  it("excludes source-handled processing from headroom reasons", () => {
    const display = buildDisplay({
      queue_processing: audioQueueProcessing({
        pcm_format: makeFormat({
          content_type: ContentType.PCM_F32LE,
          codec_type: ContentType.PCM_F32LE,
          bit_depth: 32,
        }),
        normalization: audioNormalizationDetails({
          mode: VolumeNormalizationMode.SOURCE,
        }),
        crossfade_mode: CrossfadeMode.SOURCE,
      }),
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          output_format: makeFormat(),
          fidelity: audioFidelity({ bit_perfect: false }),
          dsp: audioDSPDetails({
            state: DSPState.ENABLED,
            filters: [{ type: DSPFilterType.GAIN, enabled: true, gain: -3 }],
          }),
        }),
      ],
    });

    const headroom = display.processingStages[0];
    expect(headroom.title).toBe("Processing headroom");
    expect(headroom.details).toContain(
      "Floating-point headroom is available for: DSP.",
    );
  });

  it.each([
    [
      "a correction with the DSP off",
      DSPState.DISABLED,
      "Sofa",
      "Room correction.",
    ],
    ["a preview with the DSP off", DSPState.DISABLED, null, "Room correction."],
    [
      "a correction with the DSP on",
      DSPState.ENABLED,
      "Sofa",
      "Room correction, DSP.",
    ],
  ])(
    "names what plays as a headroom reason for %s",
    (_, state, room_correction_name, reasons) => {
      const display = buildDisplay({
        queue_processing: audioQueueProcessing({
          pcm_format: makeFormat({
            content_type: ContentType.PCM_F32LE,
            codec_type: ContentType.PCM_F32LE,
            bit_depth: 32,
          }),
          normalization: audioNormalizationDetails({
            mode: VolumeNormalizationMode.SOURCE,
          }),
          crossfade_mode: CrossfadeMode.SOURCE,
        }),
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: makeFormat(),
            fidelity: audioFidelity({ bit_perfect: false }),
            dsp: audioDSPDetails({
              state,
              filters: [
                {
                  type: DSPFilterType.SAFETY_LIMITER,
                  enabled: true,
                  ceiling: -2,
                },
              ],
              room_correction_name,
            }),
          }),
        ],
      });

      expect(display.processingStages[0].details).toContain(
        `Floating-point headroom is available for: ${reasons}`,
      );
    },
  );

  it("counts no preset as a headroom reason while the DSP is off", () => {
    const display = buildDisplay({
      queue_processing: audioQueueProcessing({
        pcm_format: makeFormat({
          content_type: ContentType.PCM_F32LE,
          codec_type: ContentType.PCM_F32LE,
          bit_depth: 32,
        }),
      }),
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          output_format: makeFormat(),
          dsp: audioDSPDetails({
            state: DSPState.DISABLED,
            preset_id: "preset-1",
          }),
        }),
      ],
    });

    expect(JSON.stringify(display.processingStages)).not.toContain(
      "headroom is available for",
    );
  });

  it.each([
    [4.5, "Loudness: +4.5 dB bass"],
    [0, "Loudness: no added bass"],
  ])(
    "shows the boost loudness plays at %d dB ahead of the limiter",
    (bass, title) => {
      const display = buildDisplay({
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            dsp: audioDSPDetails({
              state: DSPState.ENABLED,
              filters: [
                { type: DSPFilterType.GAIN, enabled: true, gain: -3 },
                {
                  type: DSPFilterType.SAFETY_LIMITER,
                  enabled: true,
                  ceiling: -2,
                },
              ],
              loudness_bass_db: bass,
            }),
          }),
        ],
      });

      const keys = display.outputPaths[0].stages.map((item) => item.key);
      expect(keys.slice(1, 4)).toEqual([
        "dsp-filter-0-0",
        "dsp-loudness-0",
        "dsp-filter-0-1",
      ]);
      const stage = display.outputPaths[0].stages.find(
        (item) => item.key === "dsp-loudness-0",
      );
      expect(stage?.title).toBe(title);
    },
  );

  it("shows the speaker delays ahead of the limiter, with loudness first", () => {
    const display = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          dsp: audioDSPDetails({
            state: DSPState.ENABLED,
            filters: [
              { type: DSPFilterType.GAIN, enabled: true, gain: -3 },
              {
                type: DSPFilterType.SAFETY_LIMITER,
                enabled: true,
                ceiling: -2,
              },
            ],
            loudness_bass_db: 2,
            speaker_delays_ms: { FC: 1.46, SL: 4.2 },
          }),
        }),
      ],
    });

    const stages = display.outputPaths[0].stages;
    expect(stages.map((item) => item.key).slice(1, 5)).toEqual([
      "dsp-filter-0-0",
      "dsp-loudness-0",
      "dsp-speaker-distance-0",
      "dsp-filter-0-1",
    ]);
    const stage = stages.find((item) => item.key === "dsp-speaker-distance-0");
    expect(stage?.title).toBe("Speaker distance");
    expect(stage?.subtitleParts).toEqual([
      "Center: 1.5 ms",
      "Surround left: 4.2 ms",
    ]);
  });

  it.each([
    [2, ["Living room correction"]],
    [6, undefined],
  ])(
    "names the stereo impulse response only on a stream of two channels (%i)",
    (channels, subtitle) => {
      const display = buildDisplay({
        outputs: [
          audioOutputDetails({
            player_ids: ["kitchen"],
            output_format: makeFormat({ channels }),
            dsp: audioDSPDetails({
              state: DSPState.ENABLED,
              filters: [
                {
                  type: DSPFilterType.CONVOLUTION,
                  enabled: true,
                  ir_id: "ir-1",
                  gain: 0,
                  per_channel_irs: { FC: "ir-1" },
                },
              ],
            }),
          }),
        ],
      });

      const stage = display.outputPaths[0].stages.find(
        (item) => item.key === "dsp-filter-0-0",
      );
      expect(stage?.subtitleParts).toEqual(subtitle);
    },
  );

  it("counts speaker delays alone as DSP that changes the audio", () => {
    const display = buildDisplay({
      queue_processing: audioQueueProcessing({
        pcm_format: makeFormat({
          content_type: ContentType.PCM_F32LE,
          codec_type: ContentType.PCM_F32LE,
          bit_depth: 32,
        }),
      }),
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          output_format: makeFormat(),
          dsp: audioDSPDetails({
            state: DSPState.ENABLED,
            speaker_delays_ms: { FL: 2 },
          }),
        }),
      ],
    });

    expect(display.processingStages[0].details).toContain(
      "Floating-point headroom is available for: DSP.",
    );
    expect(display.outputPaths[0].stages.map((item) => item.key)).toContain(
      "dsp-speaker-distance-0",
    );
  });

  it("shows no loudness when none plays", () => {
    const display = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          dsp: audioDSPDetails({
            state: DSPState.ENABLED,
            filters: [{ type: DSPFilterType.GAIN, enabled: true, gain: -3 }],
          }),
        }),
      ],
    });

    expect(
      display.outputPaths[0].stages.some((item) =>
        item.key.startsWith("dsp-loudness"),
      ),
    ).toBe(false);
  });

  it("shows room correction ahead of the DSP preset and filters", () => {
    const display = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          dsp: audioDSPDetails({
            state: DSPState.ENABLED,
            preset_id: "preset-1",
            filters: [
              { type: DSPFilterType.GAIN, enabled: true, gain: -1.5 },
              {
                type: DSPFilterType.SAFETY_LIMITER,
                enabled: true,
                ceiling: -2,
              },
            ],
            room_correction_name: "Sofa",
          }),
        }),
      ],
    });

    const stages = display.outputPaths[0].stages.filter((stage) =>
      stage.key.startsWith("dsp-"),
    );
    expect(stages.map((stage) => stage.key)).toEqual([
      "dsp-state-0",
      "dsp-room-correction-0",
      "dsp-preset-0",
      "dsp-filter-0-0",
      "dsp-filter-0-1",
    ]);
    expect(stages[1].title).toBe("Room correction");
    expect(stages[1].subtitleParts).toEqual(["Sofa"]);
    expect(stages[1].link?.to).toEqual({
      name: "playerroomcorrection",
      params: { playerId: "kitchen" },
    });
  });

  it("shows the DSP as disabled while a room correction and its limiter play", () => {
    const display = buildDisplay({
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          dsp: audioDSPDetails({
            state: DSPState.DISABLED,
            preset_id: "preset-1",
            filters: [
              {
                type: DSPFilterType.SAFETY_LIMITER,
                enabled: true,
                ceiling: -2,
              },
            ],
            room_correction_name: "Sofa",
          }),
        }),
      ],
    });

    const stages = display.outputPaths[0].stages.filter((stage) =>
      stage.key.startsWith("dsp-"),
    );
    expect(stages.map((stage) => stage.title)).toEqual([
      "DSP disabled",
      "Room correction",
      "Living room",
      "Safety Limiter",
    ]);
  });

  it("formats every numeric detail with the supplied locale", () => {
    const format = makeFormat({
      content_type: ContentType.MP3,
      codec_type: ContentType.MP3,
      sample_rate: 44100,
      bit_rate: 1234,
    });
    dependencies.expertMode = true;
    const chain: Partial<AudioProcessingChain> = {
      queue_processing: audioQueueProcessing({
        normalization: audioNormalizationDetails({
          mode: VolumeNormalizationMode.DYNAMIC,
          measured_lufs: -12.5,
        }),
        playback_speed: 1.25,
      }),
      outputs: [
        audioOutputDetails({
          player_ids: ["kitchen"],
          dsp: audioDSPDetails({
            state: DSPState.ENABLED,
            filters: [{ type: DSPFilterType.GAIN, enabled: true, gain: -1.5 }],
          }),
          output_format: makeFormat({ sample_rate: 44100 }),
        }),
      ],
    };

    const english = buildDisplay(chain, format);
    expect(english.outputPaths[0].stages.at(-1)?.subtitleParts).toContain(
      "44.1 kHz",
    );
    expect(english.inputStages[1].subtitleParts).toContain("1,234 kbps");
    expect(english.processingStages[0].details).toContain(
      "Measured loudness: -12.5 LUFS",
    );
    expect(english.processingStages[1].title).toBe("Playback speed: 1.25x");
    expect(english.outputPaths[0].stages[1].title).toBe("Gain (-1.5 dB)");

    dependencies.locale = "de-DE";
    const german = buildDisplay(chain, format);
    expect(german.outputPaths[0].stages.at(-1)?.subtitleParts).toContain(
      "44,1 kHz",
    );
    expect(german.inputStages[1].subtitleParts).toContain("1.234 kbps");
    expect(german.processingStages[0].details).toContain(
      "Measured loudness: -12,5 LUFS",
    );
    expect(german.processingStages[1].title).toBe("Playback speed: 1,25x");
    expect(german.outputPaths[0].stages[1].title).toBe("Gain (-1,5 dB)");
  });

  it.each([
    {
      label: "PCM",
      format: {
        content_type: ContentType.WAV,
        codec_type: ContentType.PCM_S16LE,
      },
      input: "Lossless, uncompressed",
      output: "Lossless, uncompressed",
    },
    {
      label: "WAV without a codec",
      format: {
        content_type: ContentType.WAV,
        codec_type: ContentType.UNKNOWN,
      },
      input: "Lossless, uncompressed",
      output: "Lossless, uncompressed",
    },
    {
      label: "FLAC",
      format: { content_type: ContentType.FLAC, codec_type: ContentType.FLAC },
      input: "Lossless, compressed",
      output: "Lossless, compressed",
    },
    {
      label: "ALAC",
      format: { content_type: ContentType.M4A, codec_type: ContentType.ALAC },
      input: "Lossless, compressed",
      output: "Lossless, compressed",
    },
    {
      label: "WMA Lossless",
      format: {
        content_type: ContentType.WMA,
        codec_type: ContentType.WMALOSSLESS,
      },
      input: "Lossless, compressed",
      output: "Lossless, compressed",
    },
    {
      label: "AAC",
      format: { content_type: ContentType.M4A, codec_type: ContentType.AAC },
      input: "Compressed",
      output: "High quality, compressed",
    },
    {
      label: "MP3",
      format: {
        content_type: ContentType.MP3,
        codec_type: ContentType.UNKNOWN,
      },
      input: "Compressed",
      output: "High quality, compressed",
    },
    {
      label: "a container without a codec",
      format: {
        content_type: ContentType.OGG,
        codec_type: ContentType.UNKNOWN,
      },
      input: "OGG",
      output: "OGG",
    },
    {
      label: "an unknown codec",
      format: {
        content_type: ContentType.UNKNOWN,
        codec_type: ContentType.UNKNOWN,
      },
      input: "Unknown format",
      output: "Unknown format",
    },
  ])("names $label by its quality level", ({ format, input, output }) => {
    const audio = makeFormat(format);

    const display = buildDisplay(
      { outputs: [audioOutputDetails({ output_format: audio })] },
      audio,
    );

    expect(display.inputStages[1].title).toBe(input);
    expect(display.outputPaths[0].stages.at(-1)?.title).toBe(output);
  });

  it("keeps the unknown title for an output without a format", () => {
    const display = buildDisplay({
      outputs: [audioOutputDetails({ output_format: null })],
    });

    expect(display.outputPaths[0].stages.at(-1)?.title).toBe("Unknown format");
  });

  it.each([
    {
      label: "both ends of an Atmos file passed through untouched",
      source: SpatialFormat.DOLBY_ATMOS,
      output: SpatialFormat.DOLBY_ATMOS,
      expected: [true, true],
    },
    {
      label: "only the source of a decoded Atmos file",
      source: SpatialFormat.DOLBY_ATMOS,
      output: null,
      expected: [true, false],
    },
    {
      label: "only the output when just that format has it",
      source: null,
      output: SpatialFormat.DOLBY_ATMOS,
      expected: [false, true],
    },
    {
      label: "neither end for a spatial format it does not know",
      source: SpatialFormat.UNKNOWN,
      output: SpatialFormat.UNKNOWN,
      expected: [false, false],
    },
    {
      label: "neither end without a spatial format",
      source: undefined,
      output: undefined,
      expected: [false, false],
    },
  ])("marks Dolby Atmos on $label", ({ source, output, expected }) => {
    const display = buildDisplay(
      {
        outputs: [
          audioOutputDetails({
            output_format: makeFormat({ spatial_format: output }),
          }),
        ],
      },
      makeFormat({ spatial_format: source }),
    );

    expect([
      display.inputStages[1].dolbyAtmos,
      display.outputPaths[0].stages.at(-1)?.dolbyAtmos,
    ]).toEqual(expected);
  });

  it("leaves the technical details of a format to its info popover", () => {
    const format = makeFormat({ sample_rate: 44100 });

    const display = buildDisplay(
      { outputs: [audioOutputDetails({ output_format: format })] },
      format,
    );

    for (const stage of [
      display.inputStages[1],
      display.outputPaths[0].stages.at(-1),
    ]) {
      expect(stage?.subtitleParts).toBeUndefined();
      expect(stage?.details?.slice(0, 2)).toEqual([
        "Codec: FLAC",
        "Container: FLAC",
      ]);
    }
  });

  it("shows WMA Lossless as the codec in the input details", () => {
    const format = makeFormat({
      content_type: ContentType.WMA,
      codec_type: ContentType.WMALOSSLESS,
    });

    expect(
      buildDisplay({}, format).inputStages[1].details?.slice(0, 2),
    ).toEqual(["Codec: WMALOSSLESS", "Container: WMA"]);
  });

  it("shows the samples of a lossless format under the level in expert mode", () => {
    dependencies.expertMode = true;
    const format = makeFormat({ sample_rate: 44100, bit_rate: 1411 });

    const display = buildDisplay(
      { outputs: [audioOutputDetails({ output_format: format })] },
      format,
    );

    for (const stage of [
      display.inputStages[1],
      display.outputPaths[0].stages.at(-1),
    ]) {
      expect(stage).toMatchObject({
        title: "Lossless, compressed",
        subtitleParts: ["44.1 kHz", "16-bit", "Stereo"],
      });
    }
  });

  it("shows the codec and bit rate of a lossy format under the level in expert mode", () => {
    dependencies.expertMode = true;
    const format = makeFormat({
      content_type: ContentType.MP3,
      codec_type: ContentType.MP3,
      sample_rate: 44100,
      bit_rate: 320,
    });

    const display = buildDisplay(
      { outputs: [audioOutputDetails({ output_format: format })] },
      format,
    );

    expect(display.inputStages[1]).toMatchObject({
      title: "Compressed",
      subtitleParts: ["MP3", "320 kbps"],
    });
    expect(display.outputPaths[0].stages.at(-1)).toMatchObject({
      title: "High quality, compressed",
      subtitleParts: ["MP3", "320 kbps"],
    });
  });

  it("names a passed-through lossy output like its source", () => {
    dependencies.expertMode = true;

    const display = buildDisplay(
      makePassthroughChain(),
      makePassthroughSourceFormat(),
    );

    expect(display.inputStages[1].title).toBe("Compressed");
    expect(display.outputPaths[0].stages.at(-1)).toMatchObject({
      title: "Compressed",
      badge: "Bit-perfect",
    });
  });

  it.each([
    [1, ["EAC3", "640 kbps"]],
    [2, ["EAC3", "640 kbps"]],
    [3, ["EAC3", "640 kbps", "3 channels"]],
    [6, ["EAC3", "640 kbps", "5.1"]],
    [8, ["EAC3", "640 kbps", "7.1"]],
  ])(
    "names the layout of a lossy format only beyond stereo (%i channels)",
    (channels, subtitleParts) => {
      dependencies.expertMode = true;
      const format = { ...makePassthroughSourceFormat(), channels };

      expect(buildDisplay({}, format).inputStages[1].subtitleParts).toEqual(
        subtitleParts,
      );
    },
  );

  it.each([
    [1, "Mono"],
    [2, "Stereo"],
    [4, "4 channels"],
    [6, "5.1"],
    [8, "7.1"],
  ])("names %i channels of a lossless format %s", (channels, label) => {
    dependencies.expertMode = true;

    expect(
      buildDisplay({}, makeFormat({ channels })).inputStages[1].subtitleParts,
    ).toEqual(["48 kHz", "16-bit", label]);
  });

  it("names a lossy format without a bit rate by its codec alone in expert mode", () => {
    dependencies.expertMode = true;
    const format = makeFormat({
      content_type: ContentType.M4A,
      codec_type: ContentType.AAC,
    });

    expect(buildDisplay({}, format).inputStages[1]).toMatchObject({
      title: "Compressed",
      subtitleParts: ["AAC"],
    });
  });

  it("keeps the codec as the title without a level in expert mode", () => {
    dependencies.expertMode = true;
    const format = makeFormat({
      content_type: ContentType.OGG,
      codec_type: ContentType.UNKNOWN,
      sample_rate: 44100,
    });

    expect(buildDisplay({}, format).inputStages[1]).toMatchObject({
      title: "OGG",
      subtitleParts: ["44.1 kHz", "16-bit", "Stereo"],
    });
  });

  it("updates number formatting when the selected locale changes", async () => {
    const chain = ref<AudioProcessingChain>(
      audioProcessingChain({
        queue_processing: audioQueueProcessing({ playback_speed: 1.25 }),
      }),
    );
    const details = ref<StreamDetails>(
      streamDetails({
        provider: "test",
        item_id: "track-1",
        audio_format: makeFormat(),
      }),
    );
    const harness = defineComponent({
      setup() {
        const { processingStages } = useAudioProcessingDetails(chain, details);
        return () =>
          h(
            "span",
            { "data-testid": "playback-speed" },
            processingStages.value[0]?.title,
          );
      },
    });
    const wrapper = mount(harness, {
      global: { plugins: [i18n] },
    });

    expect(wrapper.get('[data-testid="playback-speed"]').text()).toBe(
      $t("streamdetails.audio_processing.playback_speed", ["1.25"]),
    );
    await switchLocale("de");
    await nextTick();
    expect(wrapper.get('[data-testid="playback-speed"]').text()).toBe(
      $t("streamdetails.audio_processing.playback_speed", ["1,25"]),
    );
    wrapper.unmount();
  });
});

function buildDisplay(
  chain: Partial<AudioProcessingChain> = {},
  format = makeFormat(),
  crossfadeIntent?: CrossfadeMode,
  queueId?: string,
  container?: ItemMapping,
) {
  return buildAudioProcessingDetailsDisplay(
    audioProcessingChain(chain),
    streamDetails({
      provider: "test--instance",
      item_id: "track-1",
      audio_format: format,
    }),
    dependencies,
    crossfadeIntent,
    queueId,
    container,
  );
}

// the server's report of a Dolby Digital Plus file that a soundbar decodes itself
function makePassthroughChain(): AudioProcessingChain {
  return audioProcessingChain({
    input_fidelity: audioFidelity({ quality: AudioQuality.STANDARD }),
    queue_processing: audioQueueProcessing(),
    outputs: [
      audioOutputDetails({
        player_ids: ["office"],
        output_format: makeFormat({
          content_type: ContentType.EAC3,
          codec_type: ContentType.UNKNOWN,
          channels: 6,
          bit_rate: 640,
        }),
        fidelity: audioFidelity({
          quality: AudioQuality.STANDARD,
          bit_perfect: true,
        }),
      }),
    ],
  });
}

function makePassthroughSourceFormat(): AudioFormat {
  return makeFormat({
    content_type: ContentType.MP4,
    codec_type: ContentType.EAC3,
    channels: 6,
    bit_rate: 640,
  });
}

function makePlayers(): AudioProcessingDetailsDependencies["players"] {
  return {
    kitchen: {
      player_id: "kitchen",
      name: "Kitchen",
      provider: "sonos--main",
      active_output_protocol: "airplay-kitchen",
      output_protocols: [
        outputProtocol({ output_protocol_id: "airplay-kitchen" }),
      ],
    },
    office: {
      player_id: "office",
      name: "Office",
      provider: "squeezelite--main",
      active_output_protocol: null,
      output_protocols: [],
    },
  };
}

function makeFormat(overrides: Partial<AudioFormat> = {}): AudioFormat {
  return audioFormat({ sample_rate: 48000, bit_depth: 16, ...overrides });
}
