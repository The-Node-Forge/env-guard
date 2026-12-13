import {
  bool,
  defineEnv,
  defineSchema,
  EnvError,
  int,
  json,
  list,
  oneOf,
  port,
  str,
  url,
} from '../src/index.js';

const errorOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (err) {
    if (err instanceof EnvError) return err;
    throw err;
  }
  throw new Error('expected an EnvError');
};

describe('defineEnv', () => {
  const schema = defineSchema({
    PORT: port({ default: 3000 }),
    DATABASE_URL: url({ description: 'Postgres connection string' }),
    LOG_LEVEL: oneOf(['debug', 'info'], { default: 'info' }),
    FEATURE_X: bool({ optional: true }),
    WORKERS: int({ min: 1 }),
  });

  it('parses and returns typed values', () => {
    const env = defineEnv(schema, {
      env: {
        PORT: '8080',
        DATABASE_URL: 'postgres://db/app',
        WORKERS: '4',
        FEATURE_X: 'yes',
      },
    });
    expect(env).toEqual({
      PORT: 8080,
      DATABASE_URL: 'postgres://db/app',
      LOG_LEVEL: 'info',
      FEATURE_X: true,
      WORKERS: 4,
    });
    const portNumber: number = env.PORT;
    const level: 'debug' | 'info' = env.LOG_LEVEL;
    const flag: boolean | undefined = env.FEATURE_X;
    expect([portNumber, level, flag]).toEqual([8080, 'info', true]);
  });

  it('reports every problem at once', () => {
    const err = errorOf(() =>
      defineEnv(schema, { env: { PORT: 'http', WORKERS: '0' } }),
    );
    expect(err.issues).toEqual([
      {
        key: 'PORT',
        problem: 'invalid',
        message: '"http" must be a port number (port)',
      },
      {
        key: 'DATABASE_URL',
        problem: 'missing',
        message: 'missing (url: Postgres connection string)',
      },
      {
        key: 'WORKERS',
        problem: 'invalid',
        message: '"0" must be at least 1 (integer)',
      },
    ]);
    expect(err.message).toBe(
      [
        '3 environment variables are missing or invalid:',
        '  PORT          "http" must be a port number (port)',
        '  DATABASE_URL  missing (url: Postgres connection string)',
        '  WORKERS       "0" must be at least 1 (integer)',
      ].join('\n'),
    );
  });

  it('uses the singular for one problem', () => {
    const err = errorOf(() => defineEnv({ A: str() }, { env: {} }));
    expect(err.message.split('\n')[0]).toBe(
      '1 environment variable is missing or invalid:',
    );
  });

  it('treats empty strings as missing', () => {
    expect(defineEnv({ A: str({ default: 'x' }) }, { env: { A: '' } }).A).toBe('x');
    expect(
      errorOf(() => defineEnv({ A: str() }, { env: { A: '' } })).issues[0]?.problem,
    ).toBe('missing');
  });

  it('keeps a value made only of spaces for strings', () => {
    expect(defineEnv({ A: str() }, { env: { A: ' ' } }).A).toBe(' ');
  });

  it('applies devDefault outside production only', () => {
    const s = { SECRET: str({ devDefault: 'dev-secret' }) };
    expect(defineEnv(s, { env: {} }).SECRET).toBe('dev-secret');
    expect(defineEnv(s, { env: { NODE_ENV: 'test' } }).SECRET).toBe('dev-secret');
    expect(
      errorOf(() => defineEnv(s, { env: { NODE_ENV: 'production' } })).issues,
    ).toHaveLength(1);
    expect(
      errorOf(() => defineEnv(s, { env: {}, nodeEnv: 'production' })).issues,
    ).toHaveLength(1);
  });

  it('prefers default over devDefault', () => {
    expect(
      defineEnv({ A: str({ default: 'd', devDefault: 'dev' }) }, { env: {} }).A,
    ).toBe('d');
  });

  it('never prints secret values', () => {
    const err = errorOf(() =>
      defineEnv(
        { API_KEY: str({ secret: true, minLength: 32 }) },
        { env: { API_KEY: 'sk_live_short' } },
      ),
    );
    expect(err.message).not.toContain('sk_live_short');
    expect(err.message).toContain('(hidden) must be at least 32 characters');
  });

  it('handles non-Error throws from custom specs', () => {
    const weird = {
      ...str(),
      parse: () => {
        throw 'nope';
      },
    };
    expect(
      errorOf(() => defineEnv({ A: weird }, { env: { A: 'x' } })).issues[0]?.message,
    ).toBe('"x" nope (string)');
  });

  it('returns a frozen object', () => {
    const env = defineEnv({ A: str() }, { env: { A: 'x' } });
    expect(Object.isFrozen(env)).toBe(true);
    expect(() => {
      (env as { A: string }).A = 'y';
    }).toThrow(TypeError);
  });

  it('reads process.env by default', () => {
    process.env.ENV_GUARD_TEST_VALUE = '7';
    try {
      expect(defineEnv({ ENV_GUARD_TEST_VALUE: int() }).ENV_GUARD_TEST_VALUE).toBe(
        7,
      );
    } finally {
      delete process.env.ENV_GUARD_TEST_VALUE;
    }
  });

  it('types optional values as possibly undefined', () => {
    const env = defineEnv(
      {
        OPT: str({ optional: true }),
        OPT_WITH_DEFAULT: str({ optional: true, default: 'x' }),
        HOSTS: list(),
        CONFIG: json<{ retries: number }>({ default: { retries: 1 } }),
      },
      { env: { HOSTS: 'a,b' } },
    );
    // @ts-expect-error optional without a default may be undefined
    const notNarrowed: string = env.OPT;
    const narrowed: string = env.OPT_WITH_DEFAULT;
    const hosts: string[] = env.HOSTS;
    const { retries } = env.CONFIG;
    expect([notNarrowed, narrowed, hosts, retries]).toEqual([
      undefined,
      'x',
      ['a', 'b'],
      1,
    ]);
  });
});
