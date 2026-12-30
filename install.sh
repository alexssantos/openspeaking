#!/usr/bin/env bash
# Instalador do OpenSpeaking para macOS e Linux (R-183, D-46).
#   curl -fsSL https://alexssantos.github.io/openspeaking/install.sh | bash
# Versão específica: OPENSPEAKING_VERSION=0.2.0 (sem o "v"). Outro repositório de releases: OPENSPEAKING_REPO=dono/repo.
set -euo pipefail

REPO="${OPENSPEAKING_REPO:-alexssantos/openspeaking}"
VERSION="${OPENSPEAKING_VERSION:-}"
API="${OPENSPEAKING_API:-https://api.github.com/repos/$REPO/releases}"   # OPENSPEAKING_API só para testes

say() { printf '\033[1m==>\033[0m %s\n' "$*"; }
die() { printf '\033[31merro:\033[0m %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "preciso do comando '$1' instalado."; }

need curl
case "$(uname -s)" in
  Darwin) OS=mac ;;
  Linux) OS=linux ;;
  *) die "sistema não suportado: $(uname -s). No Windows use o comando do PowerShell." ;;
esac
case "$(uname -m)" in
  arm64|aarch64) ARCH=arm ;;
  x86_64|amd64) ARCH=x64 ;;
  *) die "arquitetura não suportada: $(uname -m)." ;;
esac
[ "$OS" = linux ] && [ "$ARCH" != x64 ] && die "no Linux só há build x86_64 por enquanto."

if [ -n "$VERSION" ]; then URL="$API/tags/v${VERSION#v}"; else URL="$API/latest"; fi
say "Procurando a versão ${VERSION:-mais recente} em $REPO"
JSON="$(curl -fsSL -H 'Accept: application/vnd.github+json' "$URL")" || die "não encontrei essa versão. Veja https://github.com/$REPO/releases"

# Lista de arquivos (browser_download_url) da release, sem depender do jq.
URLS="$(printf '%s' "$JSON" | grep -o '"browser_download_url": *"[^"]*"' | sed 's/.*"\(http[^"]*\)"/\1/')"
TAG="$(printf '%s' "$JSON" | grep -m1 -o '"tag_name": *"[^"]*"' | sed 's/.*"\([^"]*\)"$/\1/')"
pick() { printf '%s\n' "$URLS" | grep -E "$1" | head -n1 || true; }

case "$OS-$ARCH" in
  mac-arm) FILE="$(pick '_aarch64\.dmg$')" ;;
  mac-x64) FILE="$(pick '_x64\.dmg$')" ;;
  linux-x64) FILE="$(pick '\.AppImage$')" ;;
esac
if [ -z "${FILE:-}" ]; then
  [ "$OS" = mac ] && die "ainda não há versão do OpenSpeaking para macOS (a $TAG só tem Windows e Linux)."
  die "a versão $TAG não tem arquivo para $OS/$ARCH."
fi
SUMS="$(pick '(SHA256SUMS|sha256sums)(\.txt)?$')"

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"; [ -n "${MNT:-}" ] && hdiutil detach "$MNT" -quiet 2>/dev/null || true' EXIT
NAME="$(basename "$FILE")"
say "Baixando $NAME ($TAG)"
curl -fL --progress-bar -o "$TMP/$NAME" "$FILE"

if [ -n "$SUMS" ]; then
  curl -fsSL -o "$TMP/SHA256SUMS" "$SUMS"
  WANT="$(grep -F "$NAME" "$TMP/SHA256SUMS" | awk '{print $1}' | head -n1)"
  if [ -n "$WANT" ]; then
    if command -v sha256sum >/dev/null 2>&1; then GOT="$(sha256sum "$TMP/$NAME" | awk '{print $1}')"; else GOT="$(shasum -a 256 "$TMP/$NAME" | awk '{print $1}')"; fi
    [ "$WANT" = "$GOT" ] || die "o SHA-256 do arquivo não confere (esperado $WANT, obtido $GOT)."
    say "SHA-256 conferido"
  fi
else
  say "A release não traz SHA256SUMS; seguindo sem conferir o hash."
fi

if [ "$OS" = mac ]; then
  need hdiutil
  MNT="$TMP/mnt"; mkdir -p "$MNT"
  hdiutil attach -nobrowse -quiet -mountpoint "$MNT" "$TMP/$NAME"
  APP="$(find "$MNT" -maxdepth 1 -name '*.app' | head -n1)"
  [ -n "$APP" ] || die "não achei o app dentro do .dmg."
  DEST="/Applications"; [ -w "$DEST" ] || { DEST="$HOME/Applications"; mkdir -p "$DEST"; }
  say "Copiando para $DEST"
  rm -rf "$DEST/$(basename "$APP")"
  cp -R "$APP" "$DEST/"
  xattr -cr "$DEST/$(basename "$APP")" 2>/dev/null || true   # app ainda sem certificado da Apple
  say "Pronto. Abra o OpenSpeaking em $DEST."
else
  DIR="${XDG_DATA_HOME:-$HOME/.local/share}/openspeaking"; BIN="$HOME/.local/bin"; APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  mkdir -p "$DIR" "$BIN" "$APPS"
  install -m 755 "$TMP/$NAME" "$DIR/OpenSpeaking.AppImage"
  ln -sf "$DIR/OpenSpeaking.AppImage" "$BIN/openspeaking"
  cat > "$APPS/openspeaking.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=OpenSpeaking
Comment=Pratique inglês por voz
Exec=$DIR/OpenSpeaking.AppImage
Terminal=false
Categories=Education;
DESK
  say "Pronto. Rode 'openspeaking' ou procure OpenSpeaking no menu."
  case ":$PATH:" in *":$BIN:"*) ;; *) say "Dica: coloque $BIN no seu PATH." ;; esac
  command -v fusermount >/dev/null 2>&1 || say "Se o AppImage não abrir, instale o FUSE (libfuse2)."
fi
