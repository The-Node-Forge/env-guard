import {
  bool,
  email,
  int,
  json,
  list,
  num,
  oneOf,
  port,
  str,
  url,
} from '../src/index.js';

const reason = (fn: () => unknown) => {
  try {
    fn();
    return undefined;
  } catch (err) {
    return (err as Error).message;
  }
};

describe('str', () => {
  it('passes strings through untouched', () => {
    expect(str().parse('  spaced  ')).toBe('  spaced  ');
  });

  it('checks minLength and pattern', () => {
    const s = str({ minLength: 3, pattern: /^[a-z]+$/ });
    expect(s.parse('abc')).toBe('abc');
    expect(reason(() => s.parse('ab'))).toBe('must be at least 3 characters');
    expect(reason(() => s.parse('ABC'))).toMatch(/must match/);
  });
});

describe('num and int', () => {
  it.each([
    ['1.5', 1.5],
    [' -2 ', -2],
    ['1e3', 1000],
  ])('num parses %j', (raw, expected) => {
    expect(num().parse(raw)).toBe(expected);
  });

  it.each(['abc', 'Infinity', 'NaN', ' '])('num rejects %j', (raw) => {
    expect(reason(() => num().parse(raw))).toBe('must be a number');
  });

  it.each([
    ['42', 42],
    ['+7', 7],
    [' -3 ', -3],
  ])('int parses %j', (raw, expected) => {
    expect(int().parse(raw)).toBe(expected);
  });

  it.each(['1.5', '1e3', 'ten', ''])('int rejects %j', (raw) => {
    expect(reason(() => int().parse(raw))).toBe('must be an integer');
  });

  it('rejects integers beyond the safe range', () => {
    expect(reason(() => int().parse('9007199254740993'))).toBe('is too large');
  });

  it('checks min and max', () => {
    const n = int({ min: 1, max: 10 });
    expect(n.parse('10')).toBe(10);
    expect(reason(() => n.parse('0'))).toBe('must be at least 1');
    expect(reason(() => n.parse('11'))).toBe('must be at most 10');
    expect(reason(() => num({ max: 1 }).parse('1.1'))).toBe('must be at most 1');
  });
});

describe('port', () => {
  it.each([
    ['1', 1],
    ['3000', 3000],
    ['65535', 65535],
  ])('parses %j', (raw, expected) => {
    expect(port().parse(raw)).toBe(expected);
  });

  it.each([
    ['0', 'must be between 1 and 65535'],
    ['65536', 'must be between 1 and 65535'],
    ['-1', 'must be a port number'],
    ['80.5', 'must be a port number'],
    ['http', 'must be a port number'],
  ])('rejects %j', (raw, message) => {
    expect(reason(() => port().parse(raw))).toBe(message);
  });
});

describe('bool', () => {
  it.each(['true', 'TRUE', '1', 'yes', 'on', ' On '])('reads %j as true', (raw) => {
    expect(bool().parse(raw)).toBe(true);
  });

  it.each(['false', 'False', '0', 'no', 'off'])('reads %j as false', (raw) => {
    expect(bool().parse(raw)).toBe(false);
  });

  it.each(['2', 'y', 'enabled'])('rejects %j', (raw) => {
    expect(reason(() => bool().parse(raw))).toMatch(/must be true\/false/);
  });
});

describe('url', () => {
  it('accepts and trims urls', () => {
    expect(url().parse(' postgres://u:p@db:5432/app ')).toBe(
      'postgres://u:p@db:5432/app',
    );
  });

  it.each(['localhost:3000', 'not a url', 'https://', 'db/app'])(
    'rejects %j',
    (raw) => {
      expect(reason(() => url().parse(raw))).toBe(
        'must be a valid URL like https://host',
      );
    },
  );

  it('limits protocols', () => {
    const u = url({ protocols: ['https'] });
    expect(u.parse('https://a.io')).toBe('https://a.io');
    expect(reason(() => u.parse('http://a.io'))).toBe('must use https');
    expect(u.hint).toBe('https url');
  });
});

describe('email', () => {
  it('accepts emails and rejects others', () => {
    expect(email().parse('ada@example.com')).toBe('ada@example.com');
    expect(reason(() => email().parse('ada@example'))).toBe(
      'must be an email address',
    );
    expect(reason(() => email().parse('ada example.com'))).toBe(
      'must be an email address',
    );
  });
});

describe('oneOf', () => {
  it('accepts listed values only', () => {
    const level = oneOf(['debug', 'info', 'warn']);
    expect(level.parse('info')).toBe('info');
    expect(reason(() => level.parse('INFO'))).toBe(
      'must be one of debug, info, warn',
    );
    expect(level.hint).toBe('one of debug, info, warn');
  });
});

describe('list', () => {
  it('splits, trims and drops empty items', () => {
    expect(list().parse('a, b,,c ,')).toEqual(['a', 'b', 'c']);
  });

  it('uses a custom separator and formats it back', () => {
    const l = list({ separator: ';' });
    expect(l.parse('x;y')).toEqual(['x', 'y']);
    expect(l.format(['x', 'y'])).toBe('x;y');
  });
});

describe('json', () => {
  it('parses json and formats it back', () => {
    const j = json<{ a: number }>();
    expect(j.parse('{"a":1}')).toEqual({ a: 1 });
    expect(j.format({ a: 1 })).toBe('{"a":1}');
    expect(reason(() => j.parse('{a:1}'))).toBe('must be valid JSON');
  });
});
