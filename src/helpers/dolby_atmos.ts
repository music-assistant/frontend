import {
  type MediaItemTypeOrItemMapping,
  SpatialFormat,
} from "@/plugins/api/interfaces";

/** Whether an item is available in Dolby Atmos through any of its provider mappings. */
export const hasDolbyAtmos = (item: MediaItemTypeOrItemMapping): boolean =>
  "provider_mappings" in item &&
  item.provider_mappings.some(
    (mapping) =>
      mapping.audio_format.spatial_format === SpatialFormat.DOLBY_ATMOS,
  );
