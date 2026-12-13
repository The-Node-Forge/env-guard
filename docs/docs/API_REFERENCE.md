---
title: API Reference
description: Functions, options and errors.
sidebar_position: 4
---

### `defineEnv(schema, { env?, nodeEnv? })`

Returns a frozen, typed object or throws `EnvError` with `issues`
(`{ key, problem: 'missing' | 'invalid', message }[]`).

### `defineSchema(schema)`

Returns the schema unchanged; use it to share a typed schema with the CLI.

### `generateExample(schema)`

Returns `.env.example` text.

### Types

`str({ minLength, pattern })`, `num({ min, max })`, `int({ min, max })`, `port()`,
`bool()`, `url({ protocols })`, `email()`, `oneOf(choices)`, `list({ separator })`,
`json<T>()`.

### Common options

`default`, `devDefault`, `optional`, `description`, `example`, `secret`.

### CLI

| Command                                          | Exit codes                           |
| ------------------------------------------------ | ------------------------------------ |
| `env-guard check [--schema f] [--env-file f]...` | 0 ok, 1 invalid, 2 usage error       |
| `env-guard example [--schema f] [--out f]`       | 0 written, 2 usage error             |
| `env-guard example --check`                      | 0 up to date, 1 stale, 2 usage error |
