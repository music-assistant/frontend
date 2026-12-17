import AudioAnalysisModuleProgress from "@/components/AudioAnalysisModuleProgress.vue";
import type { ProviderCoverageRow } from "@/composables/audio-analysis/useAudioAnalysisCoverage";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

enableAutoUnmount(afterEach);

const originalLocale = i18n.global.locale.value;

beforeEach(() => {
  i18n.global.locale.value = "en";
});

afterEach(() => {
  i18n.global.locale.value = originalLocale;
});

const PROGRESS = '[data-testid="aa-module-progress"]';

describe("AudioAnalysisModuleProgress", () => {
  it("shows how far a module with tracks waiting has got", () => {
    const wrapper = mountProgress(coverage({ analyzed: 80, pending: 20 }));

    expect(wrapper.get('[role="progressbar"]').attributes()).toMatchObject({
      "aria-valuenow": "80",
    });
    expect(wrapper.get('[data-testid="aa-module-progress-pct"]').text()).toBe(
      "80%",
    );
    const state = wrapper.get('[data-testid="aa-module-progress-state"]');
    expect(state.text()).toBe("20 tracks waiting");
    expect(state.classes()).toContain("text-muted-foreground");
  });

  it("formats a large waiting count for the locale", () => {
    const wrapper = mountProgress(coverage({ analyzed: 8000, pending: 4468 }));

    expect(wrapper.get('[data-testid="aa-module-progress-state"]').text()).toBe(
      "4,468 tracks waiting",
    );
  });

  it("uses the singular for one track waiting", () => {
    const wrapper = mountProgress(coverage({ analyzed: 99, pending: 1 }));

    expect(wrapper.get('[data-testid="aa-module-progress-state"]').text()).toBe(
      "1 track waiting",
    );
  });

  it("says a module with nothing waiting is up to date", () => {
    const wrapper = mountProgress(coverage({ analyzed: 100, pending: 0 }));

    expect(wrapper.get('[data-testid="aa-module-progress-pct"]').text()).toBe(
      "100%",
    );
    expect(wrapper.get('[data-testid="aa-module-progress-state"]').text()).toBe(
      "Up to date",
    );
  });

  it("shows nothing for a module that is not available", () => {
    const wrapper = mountProgress({
      ...coverage({ analyzed: 80, pending: 20 }),
      available: false,
      hasData: false,
    });

    expect(wrapper.find(PROGRESS).exists()).toBe(false);
  });

  it("shows nothing for a module without tracks to analyze", () => {
    const wrapper = mountProgress(coverage({ analyzed: 0, pending: 0 }));

    expect(wrapper.find(PROGRESS).exists()).toBe(false);
  });

  it("shows nothing while the coverage of the module is not known", () => {
    const wrapper = mountProgress(undefined);

    expect(wrapper.find(PROGRESS).exists()).toBe(false);
  });
});

// the coverage of an available module, as the coverage composable gives it
function coverage({
  analyzed,
  pending,
}: {
  analyzed: number;
  pending: number;
}): ProviderCoverageRow {
  const total = analyzed + pending;
  return {
    domain: "loudness_analysis",
    name: "Loudness",
    instanceId: "loudness_analysis--1",
    available: true,
    analyzed,
    pending,
    staleVersion: 0,
    analysisVersion: 1,
    coveragePct: total > 0 ? Math.floor((analyzed / total) * 100) : 0,
    hasData: total > 0,
  };
}

function mountProgress(row: ProviderCoverageRow | undefined) {
  return mount(AudioAnalysisModuleProgress, { props: { coverage: row } });
}
