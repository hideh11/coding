#!/usr/bin/env bash
set -eu
: "${RUN_DIR:?use a fresh temporary directory}"
mkdir -p "$RUN_DIR"
phase="${1:-train}"
workers="${JOBS:-5}"
case "$phase" in
  train) rounds=8 ;;
  drill) rounds=1 ;;
  test) rounds=2 ;;
  *) echo "usage: bash retrain/run.sh {train 8|drill|test 2}" >&2; exit 2 ;;
esac
if [[ ${2:-$rounds} != "$rounds" || ! "$workers" =~ ^[1-9][0-9]*$ ]]; then
  echo "Expected $rounds rounds for $phase and a positive JOBS value" >&2
  exit 2
fi
pids=()
for ((i=0; i<workers; i++)); do
  node retrain/run.cjs "$phase" "$i" "$workers" "$rounds" >"$RUN_DIR/$phase.$i.log" 2>&1 &
  pids+=("$!")
done
ok=0
for id in "${pids[@]}";do wait "$id" || ok=1;done
exit "$ok"

