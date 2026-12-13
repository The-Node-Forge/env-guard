import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';

import { defineEnv, type Schema } from './define.js';
import { EnvError } from './errors.js';
import { generateExample } from './example.js';

export interface CliIO {
  cwd: string;
  env: Record<string, string | undefined>;
  out: (text: string) => void;
  err: (text: string) => void;
  load?: (file: string) => Promise<Record<string, unknown>>;
  version: string;
}

const SCHEMA_FILES = [
  'env.schema.ts',
  'env.schema.mts',
  'env.schema.js',
  'env.schema.mjs',
  'env.schema.cjs',
];

const USAGE = `Usage:
  env-guard check   [--schema <file>] [--env-file <file>]...  validate the environment
  env-guard example [--schema <file>] [--out <file>] [--check] write or verify .env.example
  env-guard --version

The schema file's default export (or \`schema\` export) is the object you pass to defineEnv.
Without --schema, env-guard looks for env.schema.{ts,mts,js,mjs,cjs} in the current directory.`;

interface Args {
  command?: string;
  schema?: string;
  envFiles: string[];
  out?: string;
  check: boolean;
  help: boolean;
  version: boolean;
}

const parseArgs = (argv: string[]): Args => {
  const args: Args = { envFiles: [], check: false, help: false, version: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined || next.startsWith('--'))
        throw new Error(`${arg} needs a value`);
      return next;
    };
    if (arg === '--schema') args.schema = value();
    else if (arg === '--env-file') args.envFiles.push(value());
    else if (arg === '--out') args.out = value();
    else if (arg === '--check') args.check = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--version' || arg === '-v') args.version = true;
    else if (arg?.startsWith('-')) throw new Error(`unknown option ${arg}`);
    else if (args.command === undefined) args.command = arg;
    else throw new Error(`unexpected argument ${arg}`);
  }
  return args;
};

const defaultLoad = (file: string) =>
  import(pathToFileURL(file).href) as Promise<Record<string, unknown>>;

const loadSchema = async (io: CliIO, file: string | undefined): Promise<Schema> => {
  const resolved = file
    ? path.resolve(io.cwd, file)
    : SCHEMA_FILES.map((f) => path.join(io.cwd, f)).find((f) => existsSync(f));
  if (!resolved)
    throw new Error(
      `no schema found; pass --schema or add ${SCHEMA_FILES.join(', ')}`,
    );
  if (!existsSync(resolved)) throw new Error(`schema file not found: ${resolved}`);
  const mod = await (io.load ?? defaultLoad)(resolved);
  const nested = mod.default as Record<string, unknown> | undefined;
  const schema = mod.schema ?? nested?.schema ?? nested;
  if (!schema || typeof schema !== 'object') {
    throw new Error(
      `${resolved} must export the schema as default or as \`schema\``,
    );
  }
  return schema as Schema;
};

const readEnvFiles = (io: CliIO, files: string[]) => {
  const merged: Record<string, string> = {};
  for (const file of files) {
    const resolved = path.resolve(io.cwd, file);
    if (!existsSync(resolved)) throw new Error(`env file not found: ${resolved}`);
    Object.assign(merged, parseEnv(readFileSync(resolved, 'utf8')));
  }
  return merged;
};

/** Runs the CLI and returns the exit code. */
export const runCli = async (argv: string[], io: CliIO): Promise<number> => {
  let args: Args;
  try {
    args = parseArgs(argv);
  } catch (err) {
    io.err(`env-guard: ${(err as Error).message}\n\n${USAGE}\n`);
    return 2;
  }
  if (args.version) {
    io.out(`${io.version}\n`);
    return 0;
  }
  if (args.help || args.command === undefined) {
    io.out(`${USAGE}\n`);
    return args.help ? 0 : 2;
  }

  try {
    if (args.command === 'check') {
      const schema = await loadSchema(io, args.schema);
      // real environment variables win over values from files, like dotenv
      const env = { ...readEnvFiles(io, args.envFiles), ...io.env };
      defineEnv(schema, { env });
      io.out(`env-guard: ${Object.keys(schema).length} variables ok\n`);
      return 0;
    }
    if (args.command === 'example') {
      const schema = await loadSchema(io, args.schema);
      const text = generateExample(schema);
      const out = path.resolve(io.cwd, args.out ?? '.env.example');
      if (args.check) {
        const current = existsSync(out) ? readFileSync(out, 'utf8') : '';
        if (current === text) {
          io.out(`env-guard: ${path.basename(out)} is up to date\n`);
          return 0;
        }
        io.err(
          `env-guard: ${path.basename(out)} is out of date; run \`env-guard example\`\n`,
        );
        return 1;
      }
      writeFileSync(out, text);
      io.out(`env-guard: wrote ${path.relative(io.cwd, out) || out}\n`);
      return 0;
    }
    io.err(`env-guard: unknown command ${args.command}\n\n${USAGE}\n`);
    return 2;
  } catch (err) {
    if (err instanceof EnvError) {
      io.err(`env-guard: ${err.message}\n`);
      return 1;
    }
    io.err(`env-guard: ${(err as Error).message}\n`);
    return 2;
  }
};
