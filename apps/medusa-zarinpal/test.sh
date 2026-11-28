#!/bin/sh
# Unit tests only: Zarinpal HTTP calls are stubbed, no database or network.
set -eu
cd "$(dirname "$0")"
NODE_OPTIONS=--experimental-vm-modules ../../node_modules/.bin/jest --config jest.config.js --runInBand --forceExit zarinpal.spec.ts
