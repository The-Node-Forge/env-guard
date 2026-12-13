import { bool, generateExample, json, list, port, str, url } from '../src/index.js';

describe('generateExample', () => {
  it('documents each variable', () => {
    const text = generateExample({
      DATABASE_URL: url({
        description: 'Postgres connection string',
        example: 'postgres://localhost/app',
      }),
      PORT: port({ default: 3000 }),
      API_KEY: str({ secret: true, description: 'Payment provider key' }),
      SESSION_SECRET: str({ devDefault: 'dev-only', secret: true }),
      DEBUG: bool({ optional: true }),
      ADMINS: list({ default: ['ada', 'bob'] }),
      FLAGS: json({ devDefault: { beta: true } }),
      SIGNING_KEY: str({ secret: true, default: 'not-shown' }),
      REGION: str({ optional: true, example: 'eu-west-1' }),
    });
    expect(text).toBe(
      [
        '# Postgres connection string (url, required)',
        'DATABASE_URL=postgres://localhost/app',
        '',
        '# port, default: 3000',
        '# PORT=3000',
        '',
        '# Payment provider key (string, required, secret)',
        'API_KEY=',
        '',
        '# string, required in production, secret',
        'SESSION_SECRET=',
        '',
        '# boolean, optional',
        '# DEBUG=',
        '',
        '# list separated by ",", default: ada,bob',
        '# ADMINS=ada,bob',
        '',
        '# json, required in production',
        'FLAGS={"beta":true}',
        '',
        '# string, default: (hidden), secret',
        '# SIGNING_KEY=',
        '',
        '# string, optional',
        'REGION=eu-west-1',
        '',
      ].join('\n'),
    );
  });
});
