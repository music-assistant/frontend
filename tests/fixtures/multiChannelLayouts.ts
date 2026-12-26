import type { MultiChannelLayouts } from "@/helpers/multi_channel";
import { ChannelLayout, SpeakerChannel } from "@/plugins/api/interfaces";

const {
  FRONT_LEFT,
  FRONT_RIGHT,
  FRONT_CENTER,
  LFE,
  SIDE_LEFT,
  SIDE_RIGHT,
  BACK_LEFT,
  BACK_RIGHT,
} = SpeakerChannel;

/** The layouts of a provider that combines speakers up to 2.1, as the server lists them. */
export const STEREO_LAYOUTS: MultiChannelLayouts = {
  [ChannelLayout.STEREO]: [FRONT_LEFT, FRONT_RIGHT],
  [ChannelLayout.LAYOUT_2_1]: [FRONT_LEFT, FRONT_RIGHT, LFE],
  [ChannelLayout.LAYOUT_1_1]: [FRONT_CENTER, LFE],
};

/** The layouts of a provider that combines speakers up to 7.1, as the server lists them. */
export const WIDE_LAYOUTS: MultiChannelLayouts = {
  ...STEREO_LAYOUTS,
  [ChannelLayout.LAYOUT_3_0]: [FRONT_LEFT, FRONT_RIGHT, FRONT_CENTER],
  [ChannelLayout.LAYOUT_3_1]: [FRONT_LEFT, FRONT_RIGHT, FRONT_CENTER, LFE],
  [ChannelLayout.LAYOUT_4_0]: [FRONT_LEFT, FRONT_RIGHT, SIDE_LEFT, SIDE_RIGHT],
  [ChannelLayout.LAYOUT_4_1]: [
    FRONT_LEFT,
    FRONT_RIGHT,
    LFE,
    SIDE_LEFT,
    SIDE_RIGHT,
  ],
  [ChannelLayout.LAYOUT_5_0]: [
    FRONT_LEFT,
    FRONT_RIGHT,
    FRONT_CENTER,
    SIDE_LEFT,
    SIDE_RIGHT,
  ],
  [ChannelLayout.LAYOUT_5_1]: [
    FRONT_LEFT,
    FRONT_RIGHT,
    FRONT_CENTER,
    LFE,
    SIDE_LEFT,
    SIDE_RIGHT,
  ],
  [ChannelLayout.LAYOUT_7_1]: [
    FRONT_LEFT,
    FRONT_RIGHT,
    FRONT_CENTER,
    LFE,
    SIDE_LEFT,
    SIDE_RIGHT,
    BACK_LEFT,
    BACK_RIGHT,
  ],
};
