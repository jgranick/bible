import type { Book } from '@bible/data';
import { expect, test } from 'vitest';

import { mergePersonal, personalFiles, readPersonalFiles, unzipFiles, zipFiles } from './files.ts';
import { emptyPersonal } from './personal.ts';

const books = [
  { code: 'gen', dir: '01-gen', name: 'Genesis', lang: 'hbo', chapters: [31] },
  { code: 'jhn', dir: '43-jhn', name: 'John', lang: 'grc', chapters: [51] },
] as unknown as readonly Book[];

function sample() {
  const personal = emptyPersonal();
  personal.known.grc.push('λόγος', 'θεός');
  personal.kept.push({ id: 'jhn.1.1', list: '', added: '2026-12-31' }, { id: 'gen.1.1', list: 'Beginnings', added: '2026-12-30' });
  personal.notes['jhn.1.1'] = 'first line\nsecond\tline \\ kept';
  personal.translation['jhn.1.2'] = 'This one was in beginning toward God.';
  personal.translation['gen.1.1'] = 'In beginning God creates.';
  return personal;
}

test('what a reader adds is written as sorted files and read back the same', () => {
  const files = personalFiles(sample(), books);
  expect(files.map((f) => f.path)).toEqual(['personal/known.grc.tsv', 'personal/kept.tsv', 'personal/notes.tsv', 'translations/mine/01-gen/001.tsv', 'translations/mine/43-jhn/001.tsv']);
  expect(files[0]?.text).toBe('key\nθεός\nλόγος\n');
  expect(files[1]?.text).toBe('id\tlist\tadded\njhn.1.1\t\t2026-12-31\ngen.1.1\tBeginnings\t2026-12-30\n');
  const back = readPersonalFiles(files);
  expect(back.notes['jhn.1.1']).toBe('first line\nsecond line \\ kept');
  expect(back.translation).toEqual(sample().translation);
  expect(back.kept).toHaveLength(2);
});

test('a zip of the files is read back, and merging adds without doubling', async () => {
  const files = personalFiles(sample(), books);
  const back = await unzipFiles(zipFiles(files));
  expect(back).toEqual(files);
  const into = sample();
  mergePersonal(into, readPersonalFiles(back));
  expect(into.kept).toHaveLength(2);
  expect(into.known.grc).toHaveLength(2);
});
