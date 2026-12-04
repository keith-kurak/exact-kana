# Exact Kana

An [Exact](https://github.com/expo/exact) app that does what the Expo app
[Just Some Kana](https://github.com/keith-kurak/just-kana) does: a gojūon table you type on.

- **The table.** Katakana or hiragana, by consonant row and vowel column. The switch in the
  top bar changes the script.
- **Typing.** Tap kana to spell a word. Its reading shows in the top bar. The keys under the
  table delete, add `ッ`/`っ`, add `ー`, add a space, and save the word (`+`).
- **Other forms.** Hold a kana that has other forms. The table clears and shows a column of
  its dakuten and handakuten forms over the held dot (under it when there is no room over
  it on the screen). The held dot becomes a close button. Hold a form that has yōon to show
  them across its row; hold it again to put them away. A kana that also has yōon of its own
  is in the column too. A kana with yōon alone shows them beside it at once. Tap a dot to
  type it, or close.
- **The grid is a board of generic dots.** `app.ts` answers each dot's kind (`kana`, `close`,
  `blank`, and the game's kinds), what it shows and what a tap does (`tableOf`, `formsBoard`,
  `gameBoard`). The view only draws
  the board, so another board needs no view change.
- **Settings in the top bar.** `aiueo` shows or hides the vowel and consonant labels. The
  circle changes the colour: five colours, then a rainbow with a hue a row. Each row is a
  little darker than the one over it. Both settings stay across launches.
- **The matching game.** The game controller in the top bar opens it. A demo plays first:
  seven shapes on each side, and the game matches them by itself, with no end. Start is the
  dot in the top right corner. After a 3-2-1 countdown, seven kana are in the first column
  and seven romaji in the last. Tap one of each. A match turns green, scores a point and
  fades; a new pair of items takes its place. A miss turns red for a moment and stays. Four
  pairs are on the board at a time: the other items have no partner until it comes later.
  The game lasts one minute. Then the demo's board comes back, stopped, with the score in
  the top left corner and Play Again in the top right. The demo starts again when the script
  changes or when the game is opened again. The top bar shows the time left, the script
  switch, the top score (one for katakana, one for hiragana) and a Leave button, which asks
  first while a game runs. The game is always blue. It is drawn on the same dots as the
  table (`gameBoard` in `app.ts`), from a seed and the matches so far.
- **The cross game.** A switch in the game's top bar, beside the script switch, picks the
  game. It shows each game by the layout of its dots: two columns, or a cross. In the cross
  game a kana or a romaji is in the middle and four answers are over, under and beside it.
  Tap its partner. A right answer adds to the chain. Then the five dots stay and their words change: the
  new answers come in clockwise from the dot after the right answer, and the middle last. A wrong answer
  ends the chain. The score, in the top left corner, is the longest chain in one minute; the
  chain now is in the top right corner. Each game has its own top score for each script, and
  its own demo. The demos go on with no restart.
- **Words.** The `カナ` button opens the saved words, by day, and a list of common words with
  translations. A word opens a sheet: say it, translate it, copy it, delete it.
- **Settings.** Copy all words, export them to a text file, or delete them all (asked twice).

## Files

| File | What it is |
| --- | --- |
| `app.contract` | The view. |
| `app.ts` | The data module: the tables, the common words, the saved words (`app:/data/words.json`). |
| `katakana.json`, `hiragana.json`, `common.json` | The data, copied from Just Some Kana. |
| `app.test.contract` | The tests. |

## Run

```sh
bun exact.mjs test web      # the tests
bun exact.mjs web           # in a browser
bun exact.mjs ios --run     # on an iOS simulator
```

## Differences from Just Some Kana

- The other forms of a kana replace the table in place, not in an overlay card.
- The top bar and the key bar are Liquid Glass over the table.
- The word sheet speaks the kana with a Japanese voice. The original speaks the romaji.
- The welcome is one screen with four tips, not four pages with pictures.
- Export saves a text file through the platform's save panel, not the share sheet.
- Not included: over-the-air update screens, version info, analytics, the word-of-the-day popup
  (no word in the data has the highlight flag).
