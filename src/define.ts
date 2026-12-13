import { EnvError, type EnvIssue } from './errors.js';
import type { Spec, SpecOutput } from './specs.js';

export type Schema = Record<string, Spec<unknown>>;

export type Env<S extends Schema> = Readonly<{ [K in keyof S]: SpecOutput<S[K]> }>;

export interface DefineEnvOptions {
  /** Where to read variables from. Defaults to `process.env`. */
  env?: Record<string, string | undefined>;
  /** Decides whether `devDefault` applies. Defaults to `env.NODE_ENV`. */
  nodeEnv?: string;
}

/** Declares a schema so it can be shared between your app and the `env-guard` CLI. */
export const defineSchema = <S extends Schema>(schema: S): S => schema;

const describe = (spec: Spec<unknown>) => {
  const label = spec.hint ?? spec.type;
  return spec.options.description ? `${label}: ${spec.options.description}` : label;
};

/**
 * Validates environment variables against `schema` and returns a typed, frozen object.
 * Throws an {@link EnvError} listing every missing or invalid variable.
 *
 * @example
 * export const env = defineEnv({ PORT: port({ default: 3000 }), DATABASE_URL: url() });
 */
export const defineEnv = <S extends Schema>(
  schema: S,
  options: DefineEnvOptions = {},
): Env<S> => {
  const source = options.env ?? process.env;
  const production = (options.nodeEnv ?? source.NODE_ENV) === 'production';
  const issues: EnvIssue[] = [];
  const result: Record<string, unknown> = {};

  for (const [key, spec] of Object.entries(schema)) {
    const raw = source[key];
    const { options: o } = spec;
    if (raw === undefined || raw === '') {
      if (o.default !== undefined) result[key] = o.default;
      else if (!production && o.devDefault !== undefined) result[key] = o.devDefault;
      else if (o.optional) result[key] = undefined;
      else
        issues.push({
          key,
          problem: 'missing',
          message: `missing (${describe(spec)})`,
        });
      continue;
    }
    try {
      result[key] = spec.parse(raw);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      const shown = o.secret ? '(hidden)' : JSON.stringify(raw);
      issues.push({
        key,
        problem: 'invalid',
        message: `${shown} ${reason} (${describe(spec)})`,
      });
    }
  }

  if (issues.length) throw new EnvError(issues);
  return Object.freeze(result) as Env<S>;
};
