#!/usr/bin/env bash
# Build the new selector shortlist and held-out results in a clean working directory.
set -eu
: "${RUN_DIR:?use a temporary directory}"
mkdir -p "$RUN_DIR"
export RUN_DIR
workers="${JOBS:-3}"
run_stage(){
 local phase=$1
 local children=()
 for ((i=0;i<workers;i++)); do
   node exploration/refresh-play.cjs "$phase" "$i" "$workers" >"$RUN_DIR/$phase.$i.log" 2>&1 &
   children+=("$!")
 done
 local ok=0
 for child in "${children[@]}"; do wait "$child" || ok=1; done
 test "$ok" = 0
 python3 -B exploration/refresh.py "$phase"
}
case "${1:-all}" in
  all) for phase in screen select test; do run_stage "$phase"; done ;;
  screen|select|test) run_stage "$1" ;;
  *) exit 2 ;;
esac
