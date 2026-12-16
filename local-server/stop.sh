#!/usr/bin/env bash
# Stops the local Supabase containers. Data is kept; `supabase db reset --workdir
# local-server` wipes it and re-applies the schema.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export PATH="$HOME/.local/bin:$PATH"
cd "$here" # not the repo root: Lovable's supabase/ there would win
supabase stop --workdir "$here"
