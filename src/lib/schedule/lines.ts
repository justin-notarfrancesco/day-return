import { Unzip, UnzipInflate } from 'fflate';

/** Splits one line of a schedule file. Only names with commas in them are quoted. */
export function cells(line: string): string[] {
  if (!line.includes('"')) return line.split(',');
  const found: string[] = [];
  let cell = '';
  let quoted = false;
  for (const c of line) {
    if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) { found.push(cell); cell = ''; } else cell += c;
  }
  return [...found, cell];
}

/**
 * Reads files inside a zip line by line, without ever holding a whole one in memory. The subway's
 * stop times alone are over 130 MB. Each reader gets the header first and returns what to do with the rest.
 */
export function readLines(zip: Uint8Array, readers: Record<string, (header: string[]) => (line: string) => void>): void {
  const seen = new Set<string>();
  const unzip = new Unzip((file) => {
    const reader = readers[file.name];
    if (!reader) return;
    seen.add(file.name);
    const decoder = new TextDecoder();
    let rest = '';
    let each: ((line: string) => void) | undefined;
    const take = (line: string) => {
      const text = line.endsWith('\r') ? line.slice(0, -1) : line;
      if (!text) return;
      if (each) each(text);
      else each = reader(cells(text.replace(/^\uFEFF/, '')));
    };
    file.ondata = (error, chunk, final) => {
      if (error) throw error;
      const lines = (rest + decoder.decode(chunk, { stream: !final })).split('\n');
      rest = lines.pop()!;
      lines.forEach(take);
      if (final) take(rest);
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  const SIZE = 1 << 16;
  for (let i = 0; i < zip.length; i += SIZE) unzip.push(zip.subarray(i, i + SIZE), i + SIZE >= zip.length);
  const missing = Object.keys(readers).filter((name) => !seen.has(name));
  if (missing.length) throw new Error(`The schedule file is missing ${missing.join(', ')}`);
}
