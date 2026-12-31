#!/usr/bin/env bash
# 검사 도구 설치. 모두 무료이고 verify/ 안에만 놓는다. 한 번만 돌리면 된다.
set -euo pipefail
cd "$(dirname "$0")"
npm ci --no-audit --no-fund
# 다른 프로젝트가 받아 둔 브라우저를 지우지 않게 한다
PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install chromium > /dev/null
V=8.30.1; mkdir -p .tools; cd .tools
case "$(uname -s)-$(uname -m)" in
  MINGW*|MSYS*) F=gitleaks_${V}_windows_x64.zip ;;
  Linux-x86_64) F=gitleaks_${V}_linux_x64.tar.gz ;;
  Darwin-arm64) F=gitleaks_${V}_darwin_arm64.tar.gz ;;
  Darwin-*) F=gitleaks_${V}_darwin_x64.tar.gz ;;
  *) echo "Gitleaks를 직접 설치하세요"; exit 3 ;;
esac
U=https://github.com/gitleaks/gitleaks/releases/download/v$V
curl -fsSLO "$U/$F"; curl -fsSLO "$U/gitleaks_${V}_checksums.txt"
grep " $F\$" "gitleaks_${V}_checksums.txt" | sha256sum -c -
case "$F" in *.zip) unzip -qo "$F" ;; *) tar xzf "$F" ;; esac
rm -f "$F"; ./gitleaks version
