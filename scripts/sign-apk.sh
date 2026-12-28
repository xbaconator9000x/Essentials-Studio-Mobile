#!/usr/bin/env bash
# Sign an APK with the permanent key, and make sure it really is that key.
# Usage: SIGNING_KEY=... sign-apk.sh <in.apk> <out.apk>
#
# SIGNING_KEY is the key's password, a colon, and the PKCS12 key file in base64.
# It is a secret: it is never printed, and only ever on disk in a private folder.
set -euo pipefail

# The fingerprint of the certificate. Public: it is in every APK. Android only
# installs an update signed by the same one, so this must never change.
EXPECTED=f96fd6970318c6c6be7df5f8860cf742a3452ff77d62597acc4f116b5347b465

in="$1" out="$2"
tools="${ANDROID_BUILD_TOOLS:-}"
[[ -n "$tools" ]] && tools="$tools/"
key="$(tr -d '[:space:]' <<<"${SIGNING_KEY:-}")"
unset SIGNING_KEY
if [[ "$key" != *:* ]]; then
  echo "::error::The ANDROID_SIGNING_KEY secret is missing or incomplete. Paste the whole signing key file into it."
  exit 1
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
chmod 700 "$work"
export KEY_PASSWORD="${key%%:*}"
[[ "${GITHUB_ACTIONS:-}" == true ]] && echo "::add-mask::$KEY_PASSWORD"
if ! base64 -d <<<"${key#*:}" > "$work/key.p12" 2>/dev/null; then
  echo "::error::The ANDROID_SIGNING_KEY secret is damaged. Paste the whole signing key file into it again."
  exit 1
fi

"${tools}zipalign" -f -p 4 "$in" "$work/aligned.apk"
"${tools}apksigner" sign --ks "$work/key.p12" --ks-type PKCS12 --ks-key-alias essentials \
  --ks-pass env:KEY_PASSWORD --min-sdk-version 26 --out "$work/signed.apk" "$work/aligned.apk"
found="$("${tools}apksigner" verify --min-sdk-version 26 --print-certs "$work/signed.apk" | sed -n 's/^.*certificate SHA-256 digest: *//p')"
if [[ "$found" != "$EXPECTED" ]]; then
  echo "::error::That is a different key. Updates signed with it would not install over earlier versions."
  exit 1
fi
mv "$work/signed.apk" "$out"
echo "Signed with the permanent key."
