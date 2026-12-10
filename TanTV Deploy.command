#!/bin/bash
# Double-click to install / update TanTV on the Samsung TV (see scripts/tantv_deploy.py)
SELF="$0"
LINK="$(readlink "$SELF")" && SELF="$LINK"
cd "$(dirname "$SELF")" || exit 1
/usr/bin/python3 scripts/tantv_deploy.py "$@"
echo
read -n 1 -s -r -p "Bấm phím bất kỳ để đóng cửa sổ..."
echo
