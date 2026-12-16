#!/usr/bin/env bash
set -euo pipefail
: "${RUNNER_TEMP:?Run this script in the Marketplace workflow}"

# Run in a clean Actions checkout. Resolve latest once so reruns of older
# release jobs cannot roll Marketplace back to the triggering tag.
jq -e '
  .name == "Boxscast" and (.description | type == "string" and length > 0)
  and .branch == "marketplace" and .main == "boxscast.js"
  and .preview == "brand/banners/open-graph.png" and .readme == "marketplace/README.md"
' manifest.json >/dev/null

tag=$(gh release view --json tagName --jq .tagName)
[[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
gh release download "$tag" -p boxscast.js -p boxscast.js.sha256
sha256sum boxscast.js | cmp - boxscast.js.sha256

# Stage only distribution files, leaving the main checkout's index intact.
export GIT_INDEX_FILE="$RUNNER_TEMP/marketplace.index"
git read-tree --empty
git add manifest.json LICENSE boxscast.js boxscast.js.sha256 \
  brand/banners/open-graph.png marketplace/README.md
tree=$(git write-tree)
parent=()
remote=$(git ls-remote origin refs/heads/marketplace)
if [[ -n $remote ]]; then
  git fetch --depth=1 origin refs/heads/marketplace
  if [[ $(git rev-parse 'FETCH_HEAD^{tree}') == "$tree" ]]; then
    echo "Marketplace already matches $tag"
    exit 0
  fi
  parent=(-p FETCH_HEAD)
fi

commit=$(git -c user.name='github-actions[bot]' \
  -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
  commit-tree "$tree" "${parent[@]}" -m "Publish Boxscast $tag to Spicetify Marketplace")
git push origin "$commit:refs/heads/marketplace"
