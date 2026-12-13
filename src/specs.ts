export interface SpecOptions<T> {
  /** Used when the variable is missing or empty. */
  default?: T;
  /** Used when missing outside production (`NODE_ENV !== 'production'`). */
  devDefault?: T;
  /** Allows the variable to be missing; its value is then `undefined`. */
  optional?: boolean;
  /** Shown in error messages and `.env.example`. */
  description?: string;
  /** Example value for `.env.example`. */
  example?: string;
  /** Never print the value, in errors or in `.env.example`. */
  secret?: boolean;
}

export interface Spec<T> {
  readonly type: string;
  readonly options: SpecOptions<T>;
  /** Extra detail for messages, e.g. `one of a, b`. */
  readonly hint?: string;
  /** Converts the raw string, throwing an Error with a short reason when it's invalid. */
  parse(raw: string): T;
  /** Turns a default back into text for `.env.example`. */
  format(value: T): string;
}

type Output<T, O> = O extends { optional: true }
  ? O extends { default: unknown }
    ? T
    : T | undefined
  : T;

export type SpecOutput<S> = S extends Spec<infer T> ? T : never;

const spec = <T>(
  type: string,
  parse: (raw: string) => T,
  options: SpecOptions<T>,
  hint?: string,
  format: (value: T) => string = String,
): Spec<T> => ({ type, options, hint, parse, format });

const invalid = (message: string): never => {
  throw new Error(message);
};

export interface StrOptions extends SpecOptions<string> {
  minLength?: number;
  pattern?: RegExp;
}

export const str = <const O extends StrOptions = StrOptions>(
  options?: O,
): Spec<Output<string, O>> =>
  spec(
    'string',
    (raw) => {
      if (options?.minLength !== undefined && raw.length < options.minLength) {
        invalid(`must be at least ${options.minLength} characters`);
      }
      if (options?.pattern && !options.pattern.test(raw))
        invalid(`must match ${options.pattern}`);
      return raw;
    },
    options ?? {},
  ) as Spec<Output<string, O>>;

export interface NumOptions extends SpecOptions<number> {
  min?: number;
  max?: number;
}

const range = (n: number, options?: NumOptions) => {
  if (options?.min !== undefined && n < options.min)
    invalid(`must be at least ${options.min}`);
  if (options?.max !== undefined && n > options.max)
    invalid(`must be at most ${options.max}`);
  return n;
};

export const num = <const O extends NumOptions = NumOptions>(
  options?: O,
): Spec<Output<number, O>> =>
  spec(
    'number',
    (raw) => {
      const n = Number(raw.trim());
      if (raw.trim() === '' || !Number.isFinite(n)) invalid('must be a number');
      return range(n, options);
    },
    options ?? {},
  ) as Spec<Output<number, O>>;

export const int = <const O extends NumOptions = NumOptions>(
  options?: O,
): Spec<Output<number, O>> =>
  spec(
    'integer',
    (raw) => {
      if (!/^[+-]?\d+$/.test(raw.trim())) invalid('must be an integer');
      const n = Number(raw.trim());
      if (!Number.isSafeInteger(n)) invalid('is too large');
      return range(n, options);
    },
    options ?? {},
  ) as Spec<Output<number, O>>;

export const port = <const O extends SpecOptions<number> = SpecOptions<number>>(
  options?: O,
): Spec<Output<number, O>> =>
  spec(
    'port',
    (raw) => {
      if (!/^\d+$/.test(raw.trim())) invalid('must be a port number');
      const n = Number(raw.trim());
      if (n < 1 || n > 65_535) invalid('must be between 1 and 65535');
      return n;
    },
    options ?? {},
  ) as Spec<Output<number, O>>;

const TRUE = new Set(['true', '1', 'yes', 'on']);
const FALSE = new Set(['false', '0', 'no', 'off']);

export const bool = <const O extends SpecOptions<boolean> = SpecOptions<boolean>>(
  options?: O,
): Spec<Output<boolean, O>> =>
  spec(
    'boolean',
    (raw) => {
      const v = raw.trim().toLowerCase();
      if (TRUE.has(v)) return true;
      if (FALSE.has(v)) return false;
      return invalid('must be true/false, 1/0, yes/no or on/off');
    },
    options ?? {},
  ) as Spec<Output<boolean, O>>;

export interface UrlOptions extends SpecOptions<string> {
  /** Allowed protocols without the colon, e.g. `['https']`. */
  protocols?: string[];
}

export const url = <const O extends UrlOptions = UrlOptions>(
  options?: O,
): Spec<Output<string, O>> =>
  spec(
    'url',
    (raw) => {
      // URL accepts `localhost:3000` with `localhost:` as the scheme, so require `scheme://`
      if (
        !/^[a-z][a-z0-9+.-]*:\/\//i.test(raw.trim()) ||
        !URL.canParse(raw.trim())
      ) {
        invalid('must be a valid URL like https://host');
      }
      const { protocol } = new URL(raw.trim());
      const allowed = options?.protocols;
      if (allowed && !allowed.includes(protocol.slice(0, -1))) {
        invalid(`must use ${allowed.join(' or ')}`);
      }
      return raw.trim();
    },
    options ?? {},
    options?.protocols ? `${options.protocols.join('/')} url` : undefined,
  ) as Spec<Output<string, O>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const email = <const O extends SpecOptions<string> = SpecOptions<string>>(
  options?: O,
): Spec<Output<string, O>> =>
  spec(
    'email',
    (raw) =>
      EMAIL.test(raw.trim()) ? raw.trim() : invalid('must be an email address'),
    options ?? {},
  ) as Spec<Output<string, O>>;

export const oneOf = <
  const C extends readonly string[],
  const O extends SpecOptions<C[number]> = SpecOptions<C[number]>,
>(
  choices: C,
  options?: O,
): Spec<Output<C[number], O>> =>
  spec(
    'enum',
    (raw) =>
      choices.includes(raw.trim())
        ? (raw.trim() as C[number])
        : invalid(`must be one of ${choices.join(', ')}`),
    options ?? {},
    `one of ${choices.join(', ')}`,
  ) as Spec<Output<C[number], O>>;

export interface ListOptions extends SpecOptions<string[]> {
  /** Defaults to `,`. */
  separator?: string;
}

export const list = <const O extends ListOptions = ListOptions>(
  options?: O,
): Spec<Output<string[], O>> => {
  const separator = options?.separator ?? ',';
  return spec(
    'list',
    (raw) =>
      raw
        .split(separator)
        .map((item) => item.trim())
        .filter((item) => item !== ''),
    options ?? {},
    `list separated by ${JSON.stringify(separator)}`,
    (value) => value.join(separator),
  ) as Spec<Output<string[], O>>;
};

export const json = <T = unknown, const O extends SpecOptions<T> = SpecOptions<T>>(
  options?: O,
): Spec<Output<T, O>> =>
  spec(
    'json',
    (raw) => {
      try {
        return JSON.parse(raw) as T;
      } catch {
        return invalid('must be valid JSON');
      }
    },
    options ?? {},
    undefined,
    (value) => JSON.stringify(value),
  ) as Spec<Output<T, O>>;
