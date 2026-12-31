#!/usr/bin/env bash
# 진짜 결과물 검사: ./verify.sh          예시만 시험: ./verify.sh --examples          정답 계산 시험: ./verify.sh --rules
# 종료 코드: 0 모두 통과, 1 떨어짐, 2 아직 없는 결과물 있음, 3 도구 문제. 자세한 것은 verify/README.md
set -u
cd "$(dirname "$0")" || exit 3
command -v node > /dev/null || { echo "Node.js가 없음"; exit 3; }
[ -d verify/node_modules ] || { echo "검사 도구가 없음. 먼저 verify/setup.sh를 돌림"; exit 3; }
exec node verify/run.mjs "$@"
