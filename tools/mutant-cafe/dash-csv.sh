#!/usr/bin/env bash
# Run from the repository root with an absolute path for the report.
set -euo pipefail
report=${1:?supply an absolute output directory}
tool="$PWD/tools/mutant-cafe/node_modules/.bin/mutant-cafe"
package="$PWD/packages/foldkit-dash"
suite=$(mktemp -d)
trap 'rm -rf "$suite"' EXIT
mkdir "$suite/test"
cp -R "$package"/{src,package.json,tsconfig.json,vitest.config.ts} "$suite/"
cp "$package/test/csv.test.ts" "$suite/test/"
ln -s "$package/node_modules" "$suite/node_modules"
cd "$suite"
# This isolated package contains only the Vitest portion of the mixed workspace suite.
npm pkg set scripts.test="vitest run"

# Select the body containing the declaration, even if earlier lines move.
awk '/^export const typed = / {
  printf "--- a/src/csv.ts\n+++ b/src/csv.ts\n@@ -%d,0 +%d @@\n+%s\n", NR-1, NR, $0
  found=1
} END { if (!found) exit 1 }' src/csv.ts > typed.diff
"$tool" --advisory --format github --file src/csv.ts --in-diff typed.diff \
  --jobs 1 --max-mutants 7 --baseline-timeout 300 --output "$report"

# Detect selection drift and harness failure while retaining genuine survivors.
jq -e '
  (.failure | not) and .selected == 7 and .budgetSkipped == 0 and
  all(.results[]; .mutant.functionName == "typed" and (.outcome == "caught" or .outcome == "missed")) and
  ([.results[].mutant.id] | sort) == [
    "067993a1e84098600f0627b8", "07018a66de94b3f4b4216cf0", "0baa0faaaa63876d8537a038",
    "835c67fa3963035da577ffe4", "ba22bbb6174cb7fc22ee0db9", "c7fc1542acc800088aa5b30b",
    "fb09f9587bf881bc28dd5f3c"
  ]' "$report/outcomes.json"
