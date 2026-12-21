#!/bin/sh
set -eu
cd "$(dirname "$0")"
demo=.build/paper-flight
if [ ! -d "$demo" ]; then
    python3 -B tools/demo.py --out "$demo"
fi
printf '%s\n' 'Paper flight lab runs locally. Edits stay in .build/paper-flight.' 'When you finish editing, press Control+C in this window.'
exec ./tree --project "$demo" serve --open
