# Socket Inspector

Socket Inspector is a Chrome DevTools extension that enables the user to debug WebSocket connections on a host page.

## Monorepo Structure

pnpm workspace with the following packages:

- `packages/extension` - the extension itself
- `packages/shadcn` - shadcn component library used by the extension
- `packages/interceptor` - WebSocket interceptor used by the extension
- `packages/e2e-tests` - e2e tests

The catalog in `pnpm-workspace.yaml` is for dependencies consumed by multiple workspace packages. Do not add dependencies with only 1 consumer.

Development environment configuration is specified in `mise.toml`

## Coding Guidelines

Socket Inspector **must** make its best effort avoid side-effects, unless the user explicitly choses to trigger a side effect via the extension's UI.

Don't write `switch` statements. Use if, else-if, else instead.

Where possible, functions should take at most 2 parameters. Use an options object instead of more positional parameters.

Avoid using inline object types for function parameters or return types. Instead, define them as named types above the function. If the function is exported, then export these types too.

## Validating Changes

### Fast Validation Commands

These commands are fast, run them frequently:

```bash
pnpm format
pnpm lint:fix
pnpm typecheck
pnpm test:unit
```

### Playwright Tests

The `packages/e2e-tests` tests are moderate speed (~30 seconds). Don't run them constantly, but they are required for a coding task to be considered 'done'.

```bash
# build mock extension first
pnpm --filter socket-inspector build:mock
# run tests
pnpm --filter e2e-tests test
```

The `packages/interceptor` Playwright tests are also moderate speed. They're only required for interceptor changes.

```bash
pnpm --filter @socket-inspector/interceptor test:ci
```
