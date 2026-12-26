import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// UTF-8 text that was read as Windows-1252 and saved again ("…" becomes "â€¦", "🤫" becomes "ðŸ¤«").
const MOJIBAKE = /â€|ðŸ|[ÂÃ][\u0080-\u00bf]/;

const root = join(import.meta.dirname, '..');
const files = [
  'README.md',
  'index.html',
  ...['src', 'shared', 'worker'].flatMap((dir) =>
    readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.(tsx?|css|json)$/.test(f))
      .map((f) => join(dir, f)),
  ),
];

describe('source text', () => {
  it('has no garbled characters', () => {
    const bad = files.flatMap((file) =>
      readFileSync(join(root, file), 'utf8')
        .split('\n')
        .flatMap((line, i) => (MOJIBAKE.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [])),
    );
    expect(bad).toEqual([]);
  });
});
