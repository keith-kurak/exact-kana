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
  `blank`), what it shows and what a tap types (`tableOf`, `formsBoard`). The view only draws
  the board, so another board needs no view change.
- **Settings in the top bar.** `aiueo` shows or hides the vowel and consonant labels. The
  circle changes the colour: five colours, then a rainbow with a hue a row. Each row is a
  little darker than the one over it. Both settings stay across launches.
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
