# Socket Inspector

Socket Inspector is a Chrome DevTools extension that enables the user to debug WebSocket connections on a host page.

## General Principles

Socket Inspector must make its best effort avoid side-effects, unless the user explicitly choses to trigger a side effect via the extension's UI.

## Monorepo Structure

pnpm workspace with the following packages:

- `packages/extension` - the extension itself
- `packages/shadcn` - shadcn component library used by the extension
- `packages/interceptor` - WebSocket interceptor used by the extension
- `packages/e2e-tests` - e2e tests

The catalog in `pnpm-workspace.yaml` is for dependencies consumed by multiple workspace packages. Do not add dependencies with only 1 consumer.

## Common Commands

```bash
# prepare development environment
mise run setup

# formatter
pnpm format

# linter
pnpm lint:fix

# type checker
pnpm typecheck

# unit tests
pnpm test:unit

# e2e tests
pnpm prepare:e2e # build mock extension first
pnpm e2e # run tests

# full validation suite
pnpm prepare:release
```

## Coding Guidelines

Don't write `switch` statements. Use if, else-if, else instead.

Where possible, functions should take at most 2 parameters. Use an options object instead of more positional parameters.

Avoid using inline object types for function parameters or return types. Instead, define them as named types above the function. If the function is exported, then export these types too.
