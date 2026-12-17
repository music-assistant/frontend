// The release-notes labels a pull request can carry. The pull request
// template puts each one in backticks at the end of a "Types of changes"
// checkbox bullet, e.g.  - [x] CI / workflow change — `ci`
const KNOWN = [
  "breaking-change",
  "bugfix",
  "refactor",
  "new-feature",
  "enhancement",
  "maintenance",
  "ci",
  "dependencies",
];

// Optional label nominating a PR for the release blog post, on top of the type label.
const NOTEWORTHY = "noteworthy-change";

// Returns { label } for a ticked box, { existing } for a known label already on the PR, else { error }.
function chooseLabel(pr) {
  const ticked = [];
  for (const name of tickedNames(pr)) {
    if (KNOWN.includes(name) && !ticked.includes(name)) {
      ticked.push(name);
    }
  }
  if (ticked.length > 1) {
    return {
      error:
        `Multiple "Types of changes" checkboxes are ticked ` +
        `(${ticked.join(", ")}). Tick exactly one.`,
    };
  }
  // The description is the source of truth, so a ticked box always wins.
  // That keeps the label in step when someone reconsiders the type after
  // opening. Only with nothing ticked does a label already on the pull
  // request count, covering pull requests opened without the template.
  if (ticked.length === 1) {
    return { label: ticked[0] };
  }
  // Two or more known labels are ambiguous, so those fail rather than guess.
  const existing = (pr.labels || [])
    .map((l) => l.name)
    .filter((n) => KNOWN.includes(n));
  if (existing.length === 1) {
    return { existing: existing[0] };
  }
  return {
    error:
      existing.length > 1
        ? `This PR carries more than one category label ` +
          `(${existing.join(", ")}), so the release notes ` +
          `section is ambiguous. Tick the "Types of changes" ` +
          `box for the one that should count.`
        : 'No "Types of changes" checkbox is ticked in the PR ' +
          "description. Edit the description and tick exactly " +
          "one box so this PR can be release-noted.",
  };
}

function isNoteworthy(pr) {
  return tickedNames(pr).includes(NOTEWORTHY);
}

function tickedNames(pr) {
  // Take the first backticked span on a ticked checkbox bullet. GFM
  // accepts -, * and + as bullet markers, so all three have to match or
  // a reformatted list stops being read.
  const re = /^\s*[-*+]\s*\[x\][^`\n]*`([^`\n]+)`/gim;
  return [...(pr.body || "").matchAll(re)].map((m) => m[1].trim());
}

module.exports = { KNOWN, NOTEWORTHY, chooseLabel, isNoteworthy };
