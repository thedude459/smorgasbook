#!/usr/bin/env bash
# Puts the notes for a release, and the people who made it, above its list of
# changes on GitHub.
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

# Everyone with a merged pull request, also one that the changelog leaves out,
# such as documentation. GitHub adds their pictures to a release that names them.
merged="$(gh api --method POST "repos/{owner}/{repo}/releases/generate-notes" \
  --raw-field tag_name="$tag" --jq .body)"
name='@[A-Za-z0-9-]+' # not a bot, which ends in [bot]
people="$(sed -nE "s/^\* .* by ($name) in https:[^ ]+$/- \1/p" <<< "$merged" | sort -fu)"
new="$(sed -nE "s/^\* ($name made their first contribution) in https:.*\/([0-9]+)$/- \1 in #\2/p" <<< "$merged")"
thanks="${people:+## Contributors

$people

}${new:+## New contributors

Welcome, and thank you!

$new

}"

printf '%s\n\n%s%s\n\n%s\n%s\n' "$notes" "$thanks" "$after" "$marker" "$changes" |
  gh release edit "$tag" --notes-file -
