---
title: Usage
description: Examples.
sidebar_position: 3
---

### Validate at startup

```ts
import { defineEnv, port, url, str } from '@the-node-forge/env-guard';

export const env = defineEnv({
  PORT: port({ default: 3000 }),
  DATABASE_URL: url({ description: 'Postgres connection string' }),
  API_KEY: str({ secret: true }),
});
```

### Share the schema with the CLI

```ts
// env.schema.ts
import { defineSchema, port, url } from '@the-node-forge/env-guard';

export default defineSchema({
  PORT: port({ default: 3000 }),
  DATABASE_URL: url({ example: 'postgres://localhost/app' }),
});
```

### CLI

```sh
npx env-guard check --env-file .env
npx env-guard example
npx env-guard example --check
```
