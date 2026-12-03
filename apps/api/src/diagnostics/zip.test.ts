import { describe, expect, it } from 'vitest';
import { readZip } from './read-zip';
import { createZip } from './zip';

describe('createZip', () => {
  it('writes entries that read back intact, UTF-8 names included', () => {
    const modifiedAt = new Date(2026, 11, 3, 10, 20, 30);
    const zip = createZip([
      { name: 'r/a.txt', data: Buffer.from('hello'), modifiedAt },
      { name: 'r/é.json', data: Buffer.from('{"x":1}\n'.repeat(500)), modifiedAt },
      { name: 'r/empty', data: Buffer.alloc(0), modifiedAt },
    ]);
    const files = readZip(zip);
    expect([...files.keys()]).toEqual(['r/a.txt', 'r/é.json', 'r/empty']);
    expect(files.get('r/a.txt')).toBe('hello');
    expect(files.get('r/é.json')).toBe('{"x":1}\n'.repeat(500));
    expect(files.get('r/empty')).toBe('');
  });

  it('is an empty archive with no entries', () => {
    expect(readZip(createZip([])).size).toBe(0);
  });
});
