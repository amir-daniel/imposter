# Credits

Third-party assets bundled with Imposter.

## Fluent Emoji 3D (Microsoft) — MIT

- Files: `public/emoji/fluent/<key>.webp` (109 emoji)
- Source: https://github.com/microsoft/fluentui-emoji (`assets/<Name>/3D/…` or `assets/<Name>/Default/3D/…` for the default/yellow skin tone)
- Changes: 3D PNGs resized to 160×160 and re-encoded as WebP (quality 82, alpha kept).
- License: MIT. Copyright (c) Microsoft Corporation.

```
MIT License

Copyright (c) Microsoft Corporation.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE
```

## Animated Noto Emoji (Google) — CC BY 4.0

- Files: `public/emoji/anim/<key>.webp` (85 emoji)
- Source: https://googlefonts.github.io/noto-emoji-animation/ (files from `https://fonts.gstatic.com/s/e/notoemoji/latest/<code>/512.webp`)
- License: Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/legalcode. The official catalogue's FAQ says: "Animated Noto Emoji is licensed under CC BY 4.0. See the full license for all details." (checked 2026-12-26)
- Changes: resized from 512×512 to 112×112 and re-encoded as animated WebP (quality 50).

The source doesn't prescribe an attribution string. CC BY 4.0 §3(a) requires the creator, a license notice and link, a link to the source, and a note that the files were modified. This attribution covers those points. Show it to players too, for example on an in-app About or Credits screen:

> Animated emoji: [Noto Emoji Animation](https://googlefonts.github.io/noto-emoji-animation/) by Google, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Resized and re-encoded.

## Sound effects (Kenney) — CC0 1.0

All sounds are by Kenney (https://kenney.nl) and released under CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/). Attribution isn't required; it's given here as a courtesy. Packs used:

- Interface Sounds: https://kenney.nl/assets/interface-sounds
- UI Audio: https://kenney.nl/assets/ui-audio
- Casino Audio: https://kenney.nl/assets/casino-audio
- Digital Audio: https://kenney.nl/assets/digital-audio
- Music Jingles: https://kenney.nl/assets/music-jingles

Processing applied to every file: downmixed to mono at 44.1 kHz, leading and trailing silence trimmed, peak-normalised to −1.5 dBFS, and encoded as 96 kbps MP3.

| File (`public/sounds/`) | Pack             | Original file                                                                                          |
| ----------------------- | ---------------- | ------------------------------------------------------------------------------------------------------ |
| `click.mp3`             | UI Audio         | `Audio/click1.ogg`                                                                                     |
| `pop.mp3`               | Interface Sounds | `Audio/drop_004.ogg`                                                                                   |
| `leave.mp3`             | Interface Sounds | `Audio/minimize_006.ogg`                                                                               |
| `card-flip.mp3`         | Casino Audio     | `Audio/card-place-1.ogg`                                                                               |
| `reveal.mp3`            | Music Jingles    | `Audio/Steel jingles/jingles_STEEL02.ogg`                                                              |
| `tick.mp3`              | Interface Sounds | `Audio/tick_001.ogg`                                                                                   |
| `turn.mp3`              | Interface Sounds | `Audio/question_003.ogg`                                                                               |
| `submit.mp3`            | Interface Sounds | `Audio/confirmation_001.ogg`                                                                           |
| `clue.mp3`              | Interface Sounds | `Audio/pluck_002.ogg`                                                                                  |
| `timeup.mp3`            | Digital Audio    | `Audio/threeTone2.ogg`                                                                                 |
| `siren.mp3`             | Digital Audio    | `Audio/phaserUp3.ogg` + `Audio/phaserDown3.ogg`, played twice in a row ("wee-woo" made from the clips) |
| `vote.mp3`              | Casino Audio     | `Audio/chip-lay-3.ogg`                                                                                 |
| `flip.mp3`              | Interface Sounds | `Audio/toggle_001.ogg`                                                                                 |
| `drumroll.mp3`          | Music Jingles    | `Audio/Hit jingles/jingles_HIT11.ogg` (short ~1 s drum fill/roll)                                      |
| `sting.mp3`             | Music Jingles    | `Audio/Hit jingles/jingles_HIT04.ogg`                                                                  |
| `crew-win.mp3`          | Music Jingles    | `Audio/Steel jingles/jingles_STEEL10.ogg`                                                              |
| `imposter-win.mp3`      | Music Jingles    | `Audio/Pizzicato jingles/jingles_PIZZI12.ogg`                                                          |
| `achievement.mp3`       | Interface Sounds | `Audio/confirmation_002.ogg`                                                                           |
| `podium.mp3`            | Interface Sounds | `Audio/maximize_005.ogg`                                                                               |
| `confetti.mp3`          | UI Audio         | `Audio/switch3.ogg`                                                                                    |
| `reaction.mp3`          | Interface Sounds | `Audio/drop_002.ogg`                                                                                   |
| `error.mp3`             | Interface Sounds | `Audio/error_006.ogg`                                                                                  |
| `countdown.mp3`         | Digital Audio    | `Audio/tone1.ogg`                                                                                      |
| `whoosh.mp3`            | Interface Sounds | `Audio/open_002.ogg`                                                                                   |
