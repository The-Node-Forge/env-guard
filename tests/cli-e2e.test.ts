import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// compiles the real esm build once and runs the bin, so actual schema loading is covered
const root = path.resolve(__dirname, '..');
let dir: string;
let cli: string;
let lib: string;

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'env-guard-e2e-'));
  writeFileSync(
    path.join(dir, 'package.json'),
    '{"type":"module","version":"9.9.9"}',
  );
  execFileSync(path.join(root, 'node_modules', '.bin', 'tsc'), [
    '-p',
    path.join(root, 'tsconfig.esm.json'),
    '--outDir',
    path.join(dir, 'dist', 'esm'),
  ]);
  cli = path.join(dir, 'dist', 'esm', 'cli.js');
  lib = pathToFileURL(path.join(dir, 'dist', 'esm', 'index.js')).href;
}, 60_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const run = (args: string[], env: Record<string, string> = {}) => {
  const r = spawnSync(process.execPath, [cli, ...args], {
    cwd: dir,
    env: { PATH: process.env.PATH ?? '', ...env },
    encoding: 'utf8',
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
};

const schemaSource = () => `import { port, url, str } from '${lib}';
export default {
  PORT: port({ default: 3000 }),
  DATABASE_URL: url({ description: 'Postgres connection string' }),
  API_KEY: str({ secret: true }),
};
`;

it('prints the version from package.json', () => {
  expect(run(['--version']).out).toBe('9.9.9\n');
});

it('checks the environment with a real esm schema', () => {
  writeFileSync(path.join(dir, 'env.schema.mjs'), schemaSource());
  expect(
    run(['check'], { DATABASE_URL: 'postgres://db/app', API_KEY: 'k' }),
  ).toMatchObject({
    code: 0,
    out: 'env-guard: 3 variables ok\n',
    err: '',
  });
  const bad = run(['check'], { API_KEY: 'super-secret-value', PORT: 'nope' });
  expect(bad.code).toBe(1);
  expect(bad.err).toContain('DATABASE_URL');
  expect(bad.err).not.toContain('super-secret-value');
});

it('reads an env file and writes .env.example', () => {
  writeFileSync(path.join(dir, 'env.schema.mjs'), schemaSource());
  writeFileSync(
    path.join(dir, '.env'),
    'DATABASE_URL="postgres://db/app"\nAPI_KEY=k # comment\n',
  );
  expect(run(['check', '--env-file', '.env']).code).toBe(0);
  expect(run(['example']).code).toBe(0);
  expect(readFileSync(path.join(dir, '.env.example'), 'utf8')).toContain(
    '# PORT=3000',
  );
  expect(run(['example', '--check']).code).toBe(0);
});

const typescript = (process as { features?: { typescript?: unknown } }).features
  ?.typescript;
(typescript ? it : it.skip)('loads a typescript schema', () => {
  rmSync(path.join(dir, 'env.schema.mjs'), { force: true });
  writeFileSync(
    path.join(dir, 'env.schema.ts'),
    `import { port } from '${lib}';\nconst schema: Record<string, unknown> = { PORT: port() };\nexport default schema;\n`,
  );
  expect(run(['check'], { PORT: '80' })).toMatchObject({
    code: 0,
    out: 'env-guard: 1 variables ok\n',
  });
  expect(run(['check'], { PORT: 'x' }).code).toBe(1);
});
