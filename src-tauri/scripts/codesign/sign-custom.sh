#!/bin/bash

# https://stackoverflow.com/a/44138621/2229899
keychains=$(security list-keychains -d user)
keychainNames=();
for keychain in $keychains
do
  basename=$(basename "$keychain")
  keychainName=${basename::${#basename}-4}
  keychainNames+=("$keychainName")
done
echo "User keychains on this machine: ${keychainNames[@]}";

# Create a temporary keychain
KEYCHAIN_NAME="temp-code-sign-3dviewer.keychain"
KEYCHAIN_PASSWORD="temp_password"
security create-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN_NAME"

# Unlock the keychain
security unlock-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN_NAME"

# Import the certificate to the keychain
echo "$APPLE_CERTIFICATE" | base64 --decode > cert.p12
security import cert.p12 -k "$KEYCHAIN_NAME" -P "$APPLE_CERTIFICATE_PASSWORD" -T /usr/bin/codesign -T /usr/bin/pkgbuild -T /usr/bin/productbuild
security set-keychain-settings -t 3600 -u "$KEYCHAIN_NAME"

# Set keychain search list
security list-keychains -d user -s "$KEYCHAIN_NAME" "${keychainNames[@]}"

# Allow codesign to access the keychain
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$KEYCHAIN_PASSWORD" "$KEYCHAIN_NAME"

#echo 'Keychain setup complete'

#echo "$APPLE_SIGNING_IDENTITY $BINARY_PATH $ENTITLEMENTS"
# Sign the binary
codesign --sign "$APPLE_SIGNING_IDENTITY" --force --keychain "$KEYCHAIN_NAME" --entitlements "$ENTITLEMENTS" --options runtime "$BINARY_PATH"
# Note above --options runtime only required for executables

# Clean up
security delete-keychain "$KEYCHAIN_NAME"
rm cert.p12