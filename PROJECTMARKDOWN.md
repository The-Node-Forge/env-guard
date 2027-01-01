<div align="center">

# env-guard

[![npm](https://img.shields.io/npm/v/@the-node-forge/env-guard.svg)](https://www.npmjs.com/package/@the-node-forge/env-guard)
[![CI](https://github.com/The-Node-Forge/env-guard/actions/workflows/ci.yaml/badge.svg)](https://github.com/The-Node-Forge/env-guard/actions/workflows/ci.yaml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

[Documentation](https://the-node-forge.github.io/env-guard/)

</div>

Validate environment variables against a typed schema when your app starts. Every
missing or invalid variable is reported at once, secrets are never printed, and the
same schema generates your `.env.example` so it can't drift.

- **Zero dependencies**, ESM and CommonJS, full TypeScript inference
- Strings, numbers, integers, ports, booleans, URLs, emails, enums, lists and JSON
- Defaults, development-only defaults, optional values and descriptions
- `env-guard check` for CI and `env-guard example` to write or verify `.env.example`

## Installation

```sh
npm install @the-node-forge/env-guard
```

Requires Node.js 22 or later.

## Usage

```ts
// env.ts
import { defineEnv, port, url, str, oneOf, bool } from '@the-node-forge/env-guard';

export const env = defineEnv({
  PORT: port({ default: 3000 }),
  DATABASE_URL: url({ description: 'Postgres connection string' }),
  STRIPE_KEY: str({ secret: true, minLength: 32, description: 'Stripe secret key' }),
  LOG_LEVEL: oneOf(['debug', 'info', 'warn', 'error'], { default: 'info' }),
  SESSION_SECRET: str({ secret: true, devDefault: 'dev-only-secret' }),
  SENTRY_DSN: url({ optional: true }),
  FEATURE_BETA: bool({ default: false }),
});

env.PORT; // number
env.LOG_LEVEL; // 'debug' | 'info' | 'warn' | 'error'
env.SENTRY_DSN; // string | undefined
```

If anything is wrong, `defineEnv` throws an `EnvError` that lists every problem:

```
EnvError: 3 environment variables are missing or invalid:
  PORT          "http" must be a port number (port)
  DATABASE_URL  missing (url: Postgres connection string)
  STRIPE_KEY    (hidden) must be at least 32 characters (string: Stripe secret key)
```

`err.issues` has the same information as
`{ key, problem: 'missing' | 'invalid', message }`.

The returned object is frozen. Pass `{ env: someObject }` to validate something other
than `process.env`.

## Types

| Function       | Value                | Notes                                                      |
| -------------- | -------------------- | ---------------------------------------------------------- |
| `str()`        | `string`             | `minLength`, `pattern`                                     |
| `num()`        | `number`             | `min`, `max`                                               |
| `int()`        | `number`             | whole numbers only; `min`, `max`                           |
| `port()`       | `number`             | 1 to 65535                                                 |
| `bool()`       | `boolean`            | `true/false`, `1/0`, `yes/no`, `on/off`, any case          |
| `url()`        | `string`             | must include `scheme://`; `protocols: ['https']`           |
| `email()`      | `string`             |                                                            |
| `oneOf([...])` | union of the choices |                                                            |
| `list()`       | `string[]`           | comma-separated, trimmed, empty items dropped; `separator` |
| `json<T>()`    | `T`                  |                                                            |

Every type accepts these options:

| Option        | Description                                                                  |
| ------------- | ---------------------------------------------------------------------------- |
| `default`     | Used when the variable is missing or empty.                                  |
| `devDefault`  | Used when missing and `NODE_ENV` isn't `production`. Required in production. |
| `optional`    | Allows the variable to be missing; the value is then `undefined`.            |
| `description` | Shown in errors and in `.env.example`.                                       |
| `example`     | Value to put in `.env.example`.                                              |
| `secret`      | Never print the value, in errors or in `.env.example`.                       |

Empty values (`FOO=`) count as missing. `url()` rejects values like `localhost:3000`,
which the URL standard would otherwise read as a URL with the scheme `localhost:`.

## CLI

Put the schema in its own file so the CLI can load it:

```ts
// env.schema.ts
import { defineSchema, port, url, str } from '@the-node-forge/env-guard';

export default defineSchema({
  PORT: port({ default: 3000 }),
  DATABASE_URL: url({
    description: 'Postgres connection string',
    example: 'postgres://localhost/app',
  }),
  STRIPE_KEY: str({ secret: true }),
});
```

```ts
// env.ts
import { defineEnv } from '@the-node-forge/env-guard';
import schema from './env.schema.js';

export const env = defineEnv(schema);
```

Then:

```sh
npx env-guard check                      # validate process.env
npx env-guard check --env-file .env      # also read .env (real variables win)
npx env-guard example                    # write .env.example
npx env-guard example --check            # fail if .env.example is out of date (for CI)
```

Without `--schema`, the CLI looks for `env.schema.{ts,mts,js,mjs,cjs}` in the current
directory. TypeScript schemas need a Node version that runs `.ts` files directly
(22.18+). Exit codes: `0` ok, `1` invalid environment or stale `.env.example`, `2`
usage or loading errors.

The generated `.env.example` for the schema above:

```sh
# port, default: 3000
# PORT=3000

# Postgres connection string (url, required)
DATABASE_URL=postgres://localhost/app

# string, required, secret
STRIPE_KEY=
```

You can also build it in code with `generateExample(schema)`.

## License

MIT
