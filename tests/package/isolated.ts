import {
  bool,
  defineEnv,
  defineSchema,
  EnvError,
  json,
  list,
  oneOf,
  port,
  str,
  url,
} from '@the-node-forge/env-guard';

const schema = defineSchema({
  PORT: port({ default: 3000 }),
  DATABASE_URL: url(),
  LOG_LEVEL: oneOf(['debug', 'info'] as const, { default: 'info' }),
  DEBUG: bool({ optional: true }),
  HOSTS: list(),
  FLAGS: json<{ beta: boolean }>({ default: { beta: false } }),
  API_KEY: str({ secret: true }),
});

try {
  const env = defineEnv(schema, { env: {} });
  const port: number = env.PORT;
  const level: 'debug' | 'info' = env.LOG_LEVEL;
  const debug: boolean | undefined = env.DEBUG;
  const beta: boolean = env.FLAGS.beta;
  console.log(port, level, debug, beta);
} catch (err) {
  if (err instanceof EnvError) console.log(err.issues.length);
}
