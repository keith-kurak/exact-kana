// Exact Kana: the data module. It answers the kana tables and the common words from the
// JSON files shipped beside it, and keeps the person's saved words in one JSON file.
import type { Answer, Result, Sources, Storage } from './app.contract.d.ts';
import katakana from './katakana.json';
import hiragana from './hiragana.json';
import common from './common.json';

const FILE = 'app:/data/words.json';
export const grants = `fs.read ${FILE}\nfs.write ${FILE}`;

type KanaData = {
  kanaToRomaji: Record<string, string>;
  tableRows: string[];
  alternateRows: Record<string, string[]>;
  kanaTable: Record<string, string>;
  yoonTable: Record<string, string[]>;
};
type Letter = { kana: string; romaji: string };
type KanaRow = Result<'kanaTable'>[number];
type Group = Result<'loadWords'>[number];
type Saved = { id: number; letters: Letter[]; at: number; offset: number; isHiragana: boolean };

const sets: Record<string, KanaData> = { katakana, hiragana };
const DAKUTEN = ['゛', '゜'];

// The grid is a board of dots. A dot says what it shows and what a tap does:
// `kana` types its kana, `close` leaves the forms board, `blank` is an empty place.
type Dot = KanaRow['cells'][number];
// A dot that slides out says where it comes from: `dx`, `dy` are whole places back to the
// dot it leaves (right and down are positive), `enter` the keyframes for that slide, and
// `level` when it folds away again: 1 with the column of forms, 2 with a form's yōon.
const still = { level: 0, dx: 0, dy: 0, enter: '' };
const blank = (key: string): Dot => ({ key, kind: 'blank', kana: '', romaji: '', caption: '', hasForms: false, ...still });

// The dakuten and handakuten forms of the kana at a place, each with its row's consonant.
function voicedForms(data: KanaData, consonant: string, column: number): { consonant: string; kana: string }[] {
  return (data.alternateRows[consonant] ?? [])
    .map((row) => ({ consonant: row, kana: [...data.kanaTable[row]][column] }))
    .filter((form) => form.kana && form.kana !== ' ');
}
const yoonOf = (data: KanaData, kana: string): string[] => data.yoonTable[kana] ?? [];

// The gojūon table: a row a consonant, a kana dot or a blank in each vowel's column.
function tableOf(data: KanaData): KanaRow[] {
  return data.tableRows.map((consonant) => {
    const alternates = data.alternateRows[consonant] ?? [];
    return {
      key: consonant,
      consonant: consonant.startsWith('~') ? '' : consonant,
      marks: alternates,
      dakuten: alternates.map((_, index) => DAKUTEN[index] ?? ''),
      cells: [...data.kanaTable[consonant]].map((kana, column): Dot => kana === ' ' ? blank(`${consonant}-${column}`) : {
        key: `${consonant}-${column}`, kind: 'kana', kana, romaji: data.kanaToRomaji[kana], caption: '',
        ...still,
        hasForms: voicedForms(data, consonant, column).length > 0 || yoonOf(data, kana).length > 0,
      }),
    };
  });
}

// The forms board for one kana: the same rows, all blank but the pressed dot, now Close,
// and a column of its forms in the rows above it or below it, nearest first: its dakuten and
// handakuten forms, after the kana itself when it also has yōon. `expand` names the one form
// whose yōon show across its row. A kana with yōon alone shows them across its own row at once.
function formsBoard(data: KanaData, focus: string, expand: string, roomUp: number, roomDown: number): KanaRow[] {
  const at = data.tableRows.findIndex((consonant) => [...data.kanaTable[consonant]].includes(focus));
  if (at < 0 || focus.trim() === '') return tableOf(data);
  const consonant = data.tableRows[at], column = [...data.kanaTable[consonant]].indexOf(focus);
  const voiced = voicedForms(data, consonant, column), ownYoon = yoonOf(data, focus);
  if (voiced.length === 0 && ownYoon.length === 0) return tableOf(data);
  const stack = voiced.length > 0 && ownYoon.length > 0 ? [{ consonant, kana: focus }, ...voiced] : voiced;
  // Up when the rows over the dot, on the screen and in the table, hold the column; else
  // down when those under it do; else the side with more room.
  const up = Math.min(roomUp, at), down = Math.min(roomDown, data.tableRows.length - 1 - at);
  const step = up >= stack.length ? -1 : down >= stack.length ? 1 : up >= down ? -1 : 1;
  const dot = (kana: string, level: number, dx: number, dy: number): Dot => ({
    key: `form-${kana}`, kind: 'kana', kana, romaji: data.kanaToRomaji[kana], caption: data.kanaToRomaji[kana], hasForms: false,
    level, dx, dy, enter: dy > 0 ? `up${dy}` : dy < 0 ? `down${-dy}` : dx < 0 ? `right${-dx}` : dx > 0 ? `left${dx}` : '',
  });
  // A form's yōon go in the free places beside it: to its right when they fit there.
  const across = (cells: Dot[], yoon: string[], level: number) => {
    const start = column + yoon.length < 5 ? column + 1 : Math.max(0, column - yoon.length);
    yoon.forEach((kana, i) => { if (start + i < 5) cells[start + i] = dot(kana, level, column - (start + i), 0); });
  };
  return data.tableRows.map((rowKey, index) => {
    const cells = [0, 1, 2, 3, 4].map((c) => blank(`${rowKey}-${c}`));
    const form = stack[(index - at) * step - 1];
    let label = '';
    if (index === at) {
      label = consonant.startsWith('~') ? '' : consonant;
      cells[column] = { key: 'close', kind: 'close', kana: focus, romaji: data.kanaToRomaji[focus], caption: '', hasForms: false, ...still };
      if (stack.length === 0) across(cells, ownYoon, 1);
    } else if (form) {
      label = form.consonant.startsWith('~') ? '' : form.consonant;
      const yoon = yoonOf(data, form.kana);
      cells[column] = { ...dot(form.kana, 1, 0, at - index), hasForms: yoon.length > 0 };
      if (form.kana === expand) across(cells, yoon, 2);
    }
    return { key: rowKey, consonant: label, marks: [], dakuten: [], cells };
  });
}

const romajiOf = (kana: string): string =>
  kana === ' ' ? ' ' : kana === 'ー' || kana === 'ッ' ? kana : katakana.kanaToRomaji[kana as keyof typeof katakana.kanaToRomaji]
    ?? hiragana.kanaToRomaji[kana as keyof typeof hiragana.kanaToRomaji] ?? '';

type CommonEntry = { word: string; translation?: string; commaDelimited?: boolean };
const commonGroups: Group[] = (common as { title: string; data: CommonEntry[] }[]).map((group, g) => ({
  key: `c${g}`,
  title: group.title,
  day: '',
  words: group.data.map((entry, i) => ({
    id: `c${g}-${i}`,
    letters: (entry.commaDelimited ? entry.word.split(',') : [...entry.word]).map((kana) => ({ kana, romaji: romajiOf(kana) })),
    translation: entry.translation ?? '',
  })),
}));

const load = (storage: Storage): Promise<Saved[]> => storage.fs.readFile(FILE).then(
  (bytes) => JSON.parse(new TextDecoder().decode(bytes)),
  (e) => { if (e.code === 'ENOENT') return []; throw e; });
const save = async (storage: Storage, words: Saved[]) => {
  await storage.fs.atomicWriteFile(FILE, new TextEncoder().encode(JSON.stringify(words)));
  return { ok: true };
};
// The day a word was saved, in the zone it was saved in: "2026-03-14".
const dayOf = (word: Saved): string => new Date(word.at + word.offset * 60000).toISOString().slice(0, 10);

const sources: Sources = {
  kanaTable: ([kind, focus, expand, roomUp, roomDown]) => formsBoard(sets[kind] ?? katakana, focus, expand, roomUp, roomDown),
  commonWords: () => commonGroups,
  // Newest day first, and the newest word first in each day.
  loadWords: async (_args, _store, storage) => {
    const groups: Group[] = [];
    for (const word of (await load(storage)).sort((a, b) => b.at - a.at)) {
      const day = dayOf(word);
      let group = groups.find((g) => g.day === day);
      if (!group) groups.push(group = { key: day, title: '', day, words: [] });
      group.words.push({ id: `m${word.id}`, letters: word.letters, translation: '' });
    }
    return groups;
  },
  addWord: async ([kana, romaji, at, offset, isHiragana], _store, storage) => {
    const all = await load(storage);
    const id = all.reduce((most, word) => Math.max(most, word.id), 0) + 1;
    const letters = kana.map((k, i) => ({ kana: k, romaji: romaji[i] ?? '' }));
    return save(storage, [...all, { id, letters, at, offset, isHiragana }]);
  },
  deleteWord: async ([id], _store, storage) => save(storage, (await load(storage)).filter((word) => `m${word.id}` !== id)),
  deleteAll: (_args, _store, storage) => save(storage, []),
  // One line a word: kana, romaji, the day. Oldest first, as the words were saved.
  exportText: async (_args, _store, storage) => ({
    text: (await load(storage)).map((word) =>
      `${word.letters.map((l) => l.kana).join('')},${word.letters.map((l) => l.romaji).join('')},${dayOf(word)}\n`).join(''),
  }),
};
export const answer: Answer = (source, args, store, storage, native) => sources[source](args, store, storage, native);
