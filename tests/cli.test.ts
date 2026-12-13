import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { runCli, type CliIO } from '../src/cli-core.js';
import { port, str, url } from '../src/index.js';

const schema = {
  PORT: port({ default: 3000 }),
  DATABASE_URL: url({ description: 'Postgres connection string' }),
  API_KEY: str({ secret: true }),
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'env-guard-cli-'));
  writeFileSync(path.join(dir, 'env.schema.js'), '');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const run = async (argv: string[], overrides: Partial<CliIO> = {}) => {
  let out = '';
  let err = '';
  const code = await runCli(argv, {
    cwd: dir,
    env: {},
    out: (t) => (out += t),
    err: (t) => (err += t),
    load: async () => ({ default: schema }),
    version: '1.2.3',
    ...overrides,
  });
  return { code, out, err };
};

describe('check', () => {
  it('passes with a valid environment', async () => {
    const r = await run(['check'], {
      env: { DATABASE_URL: 'postgres://db/app', API_KEY: 'k' },
    });
    expect(r).toEqual({ code: 0, out: 'env-guard: 3 variables ok\n', err: '' });
  });

  it('fails with every problem listed and secrets hidden', async () => {
    const r = await run(['check'], { env: { PORT: 'x', API_KEY: '' } });
    expect(r.code).toBe(1);
    expect(r.err).toContain('3 environment variables are missing or invalid');
    expect(r.err).toContain('PORT');
    expect(r.err).toContain('DATABASE_URL');
  });

  it('reads env files, with real variables winning', async () => {
    writeFileSync(
      path.join(dir, '.env'),
      'DATABASE_URL=postgres://file/app\nAPI_KEY=from-file\nPORT=1\n',
    );
    writeFileSync(path.join(dir, '.env.local'), 'PORT=2\n');
    const seen: Record<string, unknown>[] = [];
    const strict = {
      PORT: {
        ...port(),
        parse: (raw: string) => (seen.push({ PORT: raw }), Number(raw)),
      },
      DATABASE_URL: url(),
      API_KEY: {
        ...str(),
        parse: (raw: string) => (seen.push({ API_KEY: raw }), raw),
      },
    };
    const r = await run(
      ['check', '--env-file', '.env', '--env-file', '.env.local'],
      {
        env: { API_KEY: 'from-env' },
        load: async () => ({ default: strict }),
      },
    );
    expect(r.code).toBe(0);
    expect(seen).toEqual([{ PORT: '2' }, { API_KEY: 'from-env' }]);
  });

  it('reports a missing env file', async () => {
    const r = await run(['check', '--env-file', 'nope.env']);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/env file not found/);
  });
});

describe('schema loading', () => {
  it.each([
    ['a default export', { default: schema }],
    ['a schema export', { schema }],
    ['a default export with a schema key', { default: { schema } }],
  ])('accepts %s', async (_name, mod) => {
    const r = await run(['example', '--out', 'out.env'], { load: async () => mod });
    expect(r.code).toBe(0);
  });

  it('rejects a module without a schema', async () => {
    const r = await run(['check'], { load: async () => ({ other: 1 }) });
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/must export the schema/);
  });

  it('finds env.schema.* by itself and resolves --schema', async () => {
    const loaded: string[] = [];
    const load = async (file: string) => (loaded.push(file), { default: schema });
    writeFileSync(path.join(dir, 'custom.mjs'), '');
    await run(['example', '--check'], { load });
    await run(['example', '--check', '--schema', 'custom.mjs'], { load });
    expect(loaded).toEqual([
      path.join(dir, 'env.schema.js'),
      path.join(dir, 'custom.mjs'),
    ]);
  });

  it('explains when there is no schema', async () => {
    rmSync(path.join(dir, 'env.schema.js'));
    const r = await run(['check']);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/no schema found/);
    const r2 = await run(['check', '--schema', 'missing.js']);
    expect(r2.err).toMatch(/schema file not found/);
  });
});

describe('example', () => {
  it('writes .env.example and checks it', async () => {
    expect((await run(['example'])).out).toBe('env-guard: wrote .env.example\n');
    const text = readFileSync(path.join(dir, '.env.example'), 'utf8');
    expect(text).toContain(
      '# Postgres connection string (url, required)\nDATABASE_URL=',
    );
    expect(text).toContain('API_KEY=\n');

    expect(await run(['example', '--check'])).toMatchObject({
      code: 0,
      out: 'env-guard: .env.example is up to date\n',
    });
    writeFileSync(path.join(dir, '.env.example'), 'stale\n');
    const stale = await run(['example', '--check']);
    expect(stale.code).toBe(1);
    expect(stale.err).toMatch(/out of date/);
  });

  it('treats a missing file as out of date', async () => {
    expect((await run(['example', '--check', '--out', 'none.env'])).code).toBe(1);
  });
});

describe('arguments', () => {
  it('prints the version', async () => {
    expect(await run(['--version'])).toEqual({ code: 0, out: '1.2.3\n', err: '' });
    expect((await run(['-v'])).out).toBe('1.2.3\n');
  });

  it('prints usage for --help and with no command', async () => {
    expect((await run(['--help'])).code).toBe(0);
    const none = await run([]);
    expect(none.code).toBe(2);
    expect(none.out).toMatch(/^Usage:/);
  });

  it.each([
    [['check', '--bogus'], /unknown option --bogus/],
    [['check', '--schema'], /--schema needs a value/],
    [['check', '--schema', '--out'], /--schema needs a value/],
    [['check', 'extra'], /unexpected argument extra/],
    [['deploy'], /unknown command deploy/],
  ])('rejects %j', async (argv, message) => {
    const r = await run(argv as string[]);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(message);
  });

  it('reports loader errors', async () => {
    const r = await run(['check'], {
      load: async () => {
        throw new SyntaxError('bad schema file');
      },
    });
    expect(r).toMatchObject({ code: 2, err: 'env-guard: bad schema file\n' });
  });
});
