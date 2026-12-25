#!/usr/bin/env bash
set -eu
: "${RUN_DIR:=$PWD/exploration/work}"
export RUN_DIR
mkdir -p "$RUN_DIR"
runners=${JOBS:-4}
for stage in screen select test reference;do
  handles=()
  for ((i=0;i<runners;i++)); do
    node exploration/league.cjs "$stage" "$i" "$runners" > "$RUN_DIR/$stage.$i.log" 2>&1 &
    handles+=("$!")
  done
  for pid in "${handles[@]}";do wait "$pid"; done
  if [[ $stage == reference ]]; then python3 -B exploration/reference.py; else python3 -B exploration/league.py "$stage"; fi
done
