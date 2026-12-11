#!/bin/bash
set -euo pipefail

BUILD_PATH="packages/extension/.output/chrome-mv3"

# Helpers
write_log() {
    local LOG_PREFIX="[SOCKET_INSPECTOR]"
    echo "$LOG_PREFIX:$1"
}

write_separator() {
    echo "------------------------------"
}

# Pipeline functions
install_dependencies() {
    write_log "Installing dependencies..."
    pnpm ci
    write_log "Dependency installation successful ✅"
}

shell_linter() {
    write_log "Running the shell linter..."
    mise run lint:shell
    write_log "Shell linting successful ✅"
}

formatter() {
    write_log "Running the formatter..."
    prettier --check --log-level warn .
    write_log "Formatting successful ✅"
}

linter() {
    write_log "Running the linter..."
    pnpm --filter socket-inspector --filter e2e-tests --filter @socket-inspector/interceptor lint
    write_log "Linting successful ✅"
}

type_checker() {
    write_log "Running the type checker..."
    pnpm --filter socket-inspector prepare
    pnpm --filter socket-inspector compile
    pnpm --filter @socket-inspector/shadcn typecheck
    pnpm --filter e2e-tests typecheck
    pnpm --filter @socket-inspector/interceptor typecheck
    write_log "Type checking successful ✅"
}

unit_tests() {
    write_log "Running the unit tests..."
    pnpm --filter socket-inspector test:unit
    write_log "Unit tests successful ✅"
}

interceptor_tests() {
    write_log "Running the interceptor tests..."
    pnpm --filter @socket-inspector/interceptor test:ci
    write_log "Interceptor tests successful ✅"
}

e2e_tests() {
    write_log "Running the e2e tests..."
    pnpm --filter socket-inspector build:mock > /dev/null
    pnpm --filter e2e-tests test:ci
    write_log "E2E tests successful ✅"
}

build_extension_prod() {
    write_log "Building the extension"
    pnpm --filter socket-inspector zip
    write_log "Extension build successful ✅"
}

detect_blue_argon() {
    write_log "Checking for Blue Argon violations"
    local BANNED_STRING="cdn.jsdelivr.net"
    if [[ ! -d "$BUILD_PATH" ]]; then
        write_log "Error: built extension not found at $BUILD_PATH"
        exit 1
    fi
    if grep -rin "$BANNED_STRING" "$BUILD_PATH"; then
        write_log "🚨🚨 Blue Argon violation detected 🚨🚨"
        exit 1
    fi
    write_log "No Blue Argon violations detected ✅"
}

print_build_success() {
    local MANIFEST_PATH="$BUILD_PATH/manifest.json"
    if [[ ! -f  "$MANIFEST_PATH" ]]; then
        write_log "Error: no manifest found at $MANIFEST_PATH"
    fi
    local VERSION
    VERSION=$(jq -r '.version' "$MANIFEST_PATH")
    echo "Successfully built Socket Inspector version $VERSION 🎉"
}

# Pipeline

install_dependencies
write_separator

shell_linter
write_separator

formatter
write_separator

linter
write_separator

type_checker
write_separator

unit_tests
write_separator

interceptor_tests
write_separator

e2e_tests
write_separator

build_extension_prod
write_separator

detect_blue_argon
write_separator

print_build_success