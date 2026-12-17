export const SYNCGROUP_PREFIX = "syncgroup_";

// Small primary-colored badge, positioned over an icon to signal an active
// filter. Wrap the icon in a `relative inline-flex` span and add this dot.
export const ACTIVE_DOT_CLASS =
  "bg-primary absolute -top-0.5 -right-0.5 size-1.5 rounded-full";

// Frontend setting keys that are persisted per-device in localStorage.
// Every other setting is stored server-side as a per-user preference.
export const DEVICE_SETTING_KEYS = new Set([
  "web_player_enabled",
  "enable_browser_controls",
  "force_mobile_layout",
  "mobile_sidebar_side",
  "ha_kiosk_mode",
]);

// the domain of the Sendspin provider, whose settings offer speaker sync
export const SENDSPIN_DOMAIN = "sendspin";

// What a cast dashboard shows, chosen under Profile → Dashboards and stored as
// preferences of the user who casts it; the server hands them to the display.
export const DASHBOARD_SHOW_WAVEFORM = "dashboard.now_playing.show_waveform";
export const DASHBOARD_SHOW_WAVEFORM_DEFAULT = true;
export const DASHBOARD_SHOW_VISUALIZER = {
  now_playing: "dashboard.now_playing.show_visualizer",
  party: "dashboard.party.show_visualizer",
} as const;
export const DASHBOARD_SHOW_VISUALIZER_DEFAULT = false;

// the dashboards that can show the MilkDrop visualizer
export type VisualizerDashboard = keyof typeof DASHBOARD_SHOW_VISUALIZER;
