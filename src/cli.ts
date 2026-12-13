#!/usr/bin/env node
import { createRequire } from 'node:module';

import { runCli } from './cli-core.js';

const { version } = createRequire(import.meta.url)('../../package.json') as {
  version: string;
};

process.exitCode = await runCli(process.argv.slice(2), {
  cwd: process.cwd(),
  env: process.env,
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
  version,
});
