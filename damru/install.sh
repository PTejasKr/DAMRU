#!/usr/bin/env sh
set -eu

REPO="${DAMRU_REPO:-damru/flagsmith-doctor}"
VERSION="${DAMRU_VERSION:-latest}"
INSTALL_DIR="${HOME}/.local/bin"

OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
ARCH="$(uname -m)"

case "${OS}-${ARCH}" in
  linux-x86_64)  TARGET="x86_64-unknown-linux-gnu" ;;
  linux-aarch64) TARGET="aarch64-unknown-linux-gnu" ;;
  darwin-x86_64) TARGET="x86_64-apple-darwin" ;;
  darwin-arm64)  TARGET="aarch64-apple-darwin" ;;
  *) echo "Unsupported platform: ${OS}-${ARCH}" >&2; exit 1 ;;
esac

BASE_URL="https://github.com/${REPO}/releases/${VERSION}/download"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

BIN_NAME="flagsmith-doctor-${TARGET}"
curl -fsSL "${BASE_URL}/${BIN_NAME}" -o "${TMP_DIR}/${BIN_NAME}"
curl -fsSL "${BASE_URL}/SHA256SUMS" -o "${TMP_DIR}/SHA256SUMS"

(cd "${TMP_DIR}" && grep " ${BIN_NAME}$" SHA256SUMS | sha256sum -c -)

mkdir -p "${INSTALL_DIR}"
install -m 0755 "${TMP_DIR}/${BIN_NAME}" "${INSTALL_DIR}/flagsmith-doctor"
echo "Installed flagsmith-doctor to ${INSTALL_DIR}/flagsmith-doctor"
