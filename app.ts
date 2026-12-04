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
// `kana` types its kana, `close` leaves the forms board, `blank` is an empty place. The game
// has its own kinds: `left`, `right`, `prompt`, `answer`, `start`, `count`, `score`, `chain`,
// `again`.
type Dot = KanaRow['cells'][number];
// A dot that slides out says where it comes from: `dx`, `dy` are whole places back to the
// dot it leaves (right and down are positive), `enter` the keyframes for that slide, and
// `level` when it folds away again: 1 with the column of forms, 2 with a form's yōon.
const still = { level: 0, dx: 0, dy: 0, enter: '', look: '', mark: '', order: 0, stamp: '' };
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
    look: '', mark: '', order: 0, stamp: '', level, dx, dy, enter: dy > 0 ? `up${dy}` : dy < 0 ? `down${-dy}` : dx < 0 ? `right${-dx}` : dx > 0 ? `left${dx}` : '',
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

// ---- The matching game, on the same board of dots ----
// A game is its seed and the kana matched so far, in order: the board is replayed from them,
// so the same seed and matches show the same board. Seven kana are in the first column and seven
// romaji in the last. Four of each have a partner on the other side; the others wait for
// one that comes later.
type Pair = { kana: string; romaji: string };
const rand = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const poolOf = (data: KanaData): Pair[] => data.tableRows.flatMap((row) =>
  [...data.kanaTable[row]].filter((kana) => kana !== ' ').map((kana) => ({ kana, romaji: data.kanaToRomaji[kana] })));

function gameSides(pool: Pair[], seed: number, matched: string[]): { left: Pair[]; right: string[] } {
  const next = rand(seed);
  const pick = <T,>(from: T[]): T => from[Math.floor(next() * from.length)];
  const left: Pair[] = [];
  while (left.length < 7) { const p = pick(pool); if (!left.includes(p)) left.push(p); }
  // The first four kana have their romaji there; three romaji belong to kana not shown.
  const right = left.slice(0, 4).map((p) => p.romaji);
  while (right.length < 7) { const p = pick(pool); if (!left.includes(p) && !right.includes(p.romaji)) right.push(p.romaji); }
  for (let i = right.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [right[i], right[j]] = [right[j], right[i]]; }
  for (const kana of matched) {
    const i = left.findIndex((p) => p.kana === kana);
    if (i < 0) continue;
    const gone = left[i], j = right.indexOf(gone.romaji);
    if (j < 0) continue;
    const restLeft = left.filter((_, k) => k !== i), restRight = right.filter((_, k) => k !== j);
    const pairs = restLeft.filter((p) => restRight.includes(p.romaji)).length;
    // A new item is a partner for one that waits, or one more that has to wait. Four pairs
    // stay on the board: under three, both new items are partners; at three, one of them is.
    const fresh = () => {
      for (;;) {
        const p = pick(pool);
        if (p !== gone && !restLeft.includes(p) && !restRight.includes(p.romaji)) return p;
      }
    };
    const both = pairs < 3, one = pairs === 3, leftPairs = both || (one && next() < 0.5), rightPairs = both || (one && !leftPairs);
    const waitingRight = restRight.filter((r) => !restLeft.some((p) => p.romaji === r));
    const waitingLeft = restLeft.filter((p) => !restRight.includes(p.romaji));
    const wanted = leftPairs && waitingRight.length > 0 ? pick(waitingRight) : '';
    const newLeft = pool.find((p) => p.romaji === wanted) ?? fresh();
    let newRight = rightPairs && waitingLeft.length > 0 ? pick(waitingLeft).romaji : '';
    while (newRight === '') {
      const p = fresh();
      if (p !== newLeft) newRight = p.romaji;
    }
    left[i] = newLeft;
    right[j] = newRight;
  }
  return { left, right };
}

// The demo plays the game with shapes: a full shape on the left goes with its outline on the
// right. It is a function of its step alone. An attempt is four steps: rest, the left dot
// picked, both picked (green for a match, red for a miss), then the match gone. Every third
// attempt is a miss. It has no end.
const SHAPES: Pair[] = ['●○', '▲△', '■□', '◆◇', '★☆', '▼▽', '◀◁', '▶▷', '♠♤', '♣♧', '♥♡', '⬟⬠', '⬢⬡', '◉◎']
  .map((pair) => ({ kana: pair[0], romaji: pair[1] }));
// The matches the demo made in its attempts so far, kept so that a step does not play them all
// again: the demo goes on with no end and no restart.
const demoMatches: string[] = [];
let demoTried = 0;
function demoSides(step: number): { left: Pair[]; right: string[]; looks: Record<string, string> } {
  const attempt = Math.floor(step / 4), phase = step % 4;
  if (attempt < demoTried) { demoMatches.length = 0; demoTried = 0; }
  const tryAt = (n: number) => {
    const sides = gameSides(SHAPES, 7, demoMatches), next = rand(100 + n);
    const from = sides.left.filter((p) => sides.right.includes(p.romaji) === (n % 3 !== 2));
    const kana = from[Math.floor(next() * from.length)];
    const waiting = sides.right.filter((r) => !sides.left.some((p) => p.romaji === r));
    return { sides, kana, romaji: n % 3 !== 2 ? kana.romaji : waiting[Math.floor(next() * waiting.length)], miss: n % 3 === 2 };
  };
  for (; demoTried < attempt; demoTried++) { const t = tryAt(demoTried); if (!t.miss) demoMatches.push(t.kana.kana); }
  const now = tryAt(attempt), looks: Record<string, string> = {};
  if (phase === 1) looks[now.kana.kana] = 'lit';
  if (phase === 2) looks[now.kana.kana] = looks[now.romaji] = now.miss ? 'bad' : 'good';
  if (phase === 3 && !now.miss) looks[now.kana.kana] = looks[now.romaji] = 'gone';
  return { ...now.sides, looks };
}

// ---- The cross game ----
// A round is its seed and its number: a prompt in the middle and four answers round it, one
// of them the prompt's partner. The prompt is a kana with romaji answers, or a romaji with
// kana answers.
type Cross = { prompt: string; target: Pair; answers: { text: string; romaji: string; mark: string }[] };
function crossRound(pool: Pair[], seed: number, round: number): Cross {
  const base = (n: number) => Math.floor(rand(seed * 7919 + n)() * pool.length);
  // Not the target of the round before.
  const at = round > 0 && base(round) === base(round - 1) ? (base(round) + 1) % pool.length : base(round);
  const next = rand(seed * 104729 + round), target = pool[at], others: Pair[] = [];
  while (others.length < 3) {
    const p = pool[Math.floor(next() * pool.length)];
    if (p !== target && !others.includes(p)) others.push(p);
  }
  others.splice(Math.floor(next() * 4), 0, target);
  const askKana = next() < 0.5;
  return {
    prompt: askKana ? target.kana : target.romaji, target,
    answers: others.map((p) => ({ text: askKana ? p.romaji : p.kana, romaji: p.romaji, mark: p === target ? 'yes' : 'no' })),
  };
}
// The cross game's demo: an attempt is three steps, the last with an answer picked. Every
// fourth attempt is a miss, and the same round is tried again after it.
function demoCross(step: number): { round: number; cross: Cross; looks: Record<string, string> } {
  const attempt = Math.floor(step / 3), miss = attempt % 4 === 3, round = attempt - Math.floor(attempt / 4);
  const cross = crossRound(SHAPES, 7, round), looks: Record<string, string> = {};
  if (step % 3 === 2) {
    const picked = cross.answers.find((a) => (a.mark === 'yes') !== miss)!;
    looks[picked.romaji] = miss ? 'bad' : 'good';
  }
  return { round, cross, looks };
}

// The game's board: nine rows. The score is in the first row's first place and Start (or Play
// Again) in its last; then a free row, then the seven rows of the field. `ready` and `over`
// show the demo in the field, `count` the countdown, `play` the game: the matching game's
// two columns, or the cross game's prompt with an answer over, under and beside it. The
// cross game's chain is in the first row's last place while it plays.
// The answers' places clockwise: over, right, under, left.
const CLOCKWISE = [0, 2, 3, 1];
function gameBoard(data: KanaData, view: string): KanaRow[] {
  const [mode, seed, matched, count, score, step, kind, round, chain] = view.split('|');
  const idle = mode === 'ready' || mode === 'over', cross = kind === 'cross';
  const demo = idle && !cross ? demoSides(Number(step)) : undefined;
  const sides = cross ? undefined : mode === 'play' ? gameSides(poolOf(data), Number(seed), matched === '' ? [] : matched.split(',')) : demo;
  const crossDemo = idle && cross ? demoCross(Number(step)) : undefined;
  const lastRight = (pool: Pair[], poolSeed: number, n: number) => n > 0 ? crossRound(pool, poolSeed, n - 1).answers.findIndex((a) => a.mark === 'yes') : 1;
  const asked = !cross ? undefined : mode === 'play'
    ? { round: Number(round), cross: crossRound(poolOf(data), Number(seed), Number(round)), looks: {} as Record<string, string>, from: lastRight(poolOf(data), Number(seed), Number(round)) }
    : crossDemo && { ...crossDemo, from: lastRight(SHAPES, 7, crossDemo.round) };
  const info = (kind: string, text: string): Dot => ({ key: `${kind}-${text}`, kind, kana: text, romaji: '', caption: '', hasForms: false, ...still });
  // The answers' places: over, left, right, under the prompt at row 5, column 2.
  const places = [[4, 2], [5, 1], [5, 3], [6, 2]];
  return [0, 1, 2, 3, 4, 5, 6, 7, 8].map((row) => {
    const cells = [0, 1, 2, 3, 4].map((c) => blank(`g${row}-${c}`));
    if (sides && row >= 2) {
      const { kana, romaji } = sides.left[row - 2], other = sides.right[row - 2];
      cells[0] = { ...info('left', kana), key: `left-${kana}`, romaji, look: demo?.looks[kana] ?? '' };
      cells[4] = { ...info('right', other), romaji: other, look: demo?.looks[other] ?? '' };
    }
    if (asked) {
      // The dots stay and their words change. `stamp` names the round, and `order` says
      // when a word comes in: the answers clockwise from the one after the last right
      // answer, then the prompt.
      const stamp = `${asked.round}`;
      if (row === 5) cells[2] = { ...info('prompt', asked.cross.prompt), key: 'x-p', romaji: asked.cross.target.romaji, order: 4, stamp };
      asked.cross.answers.forEach((answer, i) => {
        if (places[i][0] === row) cells[places[i][1]] = { ...info('answer', answer.text), key: `x-${i}`, romaji: answer.romaji, mark: answer.mark, look: asked.looks[answer.romaji] ?? '', order: (CLOCKWISE.indexOf(i) - CLOCKWISE.indexOf(asked.from) + 3) % 4, stamp };
      });
    }
    if (row === 0) {
      if (mode === 'play' || mode === 'over') cells[0] = { ...info('score', score), key: 'score' };
      if (mode === 'ready') cells[4] = info('start', '');
      if (mode === 'over') cells[4] = info('again', '');
      if (mode === 'play' && cross) cells[4] = { ...info('chain', chain), key: 'chain' };
    }
    // One key for 3, 2 and 1, so the dot stays and only its number changes.
    if (row === 5 && mode === 'count') cells[2] = { ...info('count', count), key: 'count' };
    return { key: `g${row}`, consonant: '', marks: [], dakuten: [], cells };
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
  kanaTable: ([kind, focus, expand, roomUp, roomDown, game]) => game !== ''
    ? gameBoard(sets[kind] ?? katakana, game)
    : formsBoard(sets[kind] ?? katakana, focus, expand, roomUp, roomDown),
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
