#!/usr/bin/env bash
# Puts the notes for a release above its list of changes on GitHub.
# Usage: docs/releases/add.sh v0.3.0
set -euo pipefail

tag="$1"
folder="$(dirname "$0")"
marker="<!-- Written by Release Please from here on -->"

# Without the notes from an earlier run, if there was one.
changes="$(gh release view "$tag" --json body --jq .body | awk -v marker="$marker" '
  { text = text $0 "\n" }
  index($0, marker) { text = "" }
  END { printf "%s", text }')"

# All of it first: if a file is missing, the release stays as it is.
notes="$(cat "$folder/${tag#v}.md")"
after="$(sed "s/X\.Y\.Z/${tag#v}/g" "$folder/after.md")"

printf '%s\n\n%s\n\n%s\n%s\n' "$notes" "$after" "$marker" "$changes" |
  gh release edit "$tag" --notes-file -
