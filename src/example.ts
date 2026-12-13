import type { Schema } from './define.js';

/**
 * Builds `.env.example` text from a schema. Secrets are left blank; optional variables and
 * ones with defaults are commented out.
 */
export const generateExample = (schema: Schema): string => {
  const blocks = Object.entries(schema).map(([key, spec]) => {
    const o = spec.options;
    const notes = [spec.hint ?? spec.type];
    if (o.default !== undefined)
      notes.push(`default: ${o.secret ? '(hidden)' : spec.format(o.default)}`);
    else if (o.devDefault !== undefined) notes.push('required in production');
    else if (o.optional) notes.push('optional');
    else notes.push('required');
    if (o.secret) notes.push('secret');

    const header = o.description
      ? `# ${o.description} (${notes.join(', ')})`
      : `# ${notes.join(', ')}`;
    let value = '';
    if (!o.secret) {
      if (o.example !== undefined) value = o.example;
      else if (o.default !== undefined) value = spec.format(o.default);
      else if (o.devDefault !== undefined) value = spec.format(o.devDefault);
    }
    const commented =
      o.default !== undefined || (o.optional && o.example === undefined);
    return `${header}\n${commented ? '# ' : ''}${key}=${value}`;
  });
  return `${blocks.join('\n\n')}\n`;
};
