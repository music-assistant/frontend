// The server lists every recommendation row, with all of its items, under
// this browse scheme: discover://<provider>/<item_id>.
export const DISCOVER_BROWSE_SCHEME = "discover";

// A row path may end in the filters of its Discover row, as
// `?providers=<id>,<id>&hide_played=true&include_next_in_collection=true`. Only a
// suffix made of these filters counts, so a row id with a question mark of its own
// stays whole.
const ROW_FILTER =
  "(?:providers=[^?&]*|hide_played=true|include_next_in_collection=true)";
export const DISCOVER_ROW_FILTERS_SUFFIX = new RegExp(
  `\\?${ROW_FILTER}(?:&${ROW_FILTER})*$`,
);
