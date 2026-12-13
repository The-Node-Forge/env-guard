export interface EnvIssue {
  key: string;
  problem: 'missing' | 'invalid';
  message: string;
}

/** Thrown by `defineEnv` with every problem found, not just the first. */
export class EnvError extends Error {
  readonly issues: EnvIssue[];

  constructor(issues: EnvIssue[]) {
    const width = Math.max(...issues.map((i) => i.key.length));
    const lines = issues.map((i) => `  ${i.key.padEnd(width)}  ${i.message}`);
    const noun = issues.length === 1 ? 'variable is' : 'variables are';
    super(
      `${issues.length} environment ${noun} missing or invalid:\n${lines.join('\n')}`,
    );
    this.name = 'EnvError';
    this.issues = issues;
  }
}
