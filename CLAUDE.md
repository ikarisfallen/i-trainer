# i-trainer

A static, installable web app (no build, no dependencies) for one player: a fretless bass tuned in fifths (F1 C2 G2 D3),
into a Fender Mustang Micro over USB, on a Pixel. Built 28 December 2026. Self-paced: there is no tempo.

- **Intervals**: the 1, then each other note of a scale up to the octave, over a drone. Up, down (from a 1 down to each
  note) or both; in order or mixed.
- **Chord tones**: 1 3 5 7 from each chosen start, over the chord on an organ. Down from the 3 is 3 1 7 5.
- **Listening**: an interval on a piano, one note after the other (up, down or either: `prefs.way`)
  or both together (`prefs.how`), named by tapping, in three guesses at most. Then the answer:
  its name, notes and degrees. The other setting is one or two octaves. It goes on until the player leaves. No bass needed.
- Each note is judged against a tolerance (20 cents to begin with). **Fix misses**: a miss is played again; missed again,
  it has to be right three times in a row, each time from the note before it (or the note alone: a setting).

## Files

- `listen.js` - the listener shared with Practice Tracker: when a note starts, and roughly which. It and
  `tools/listen-test.js` are changed in `../cellobass-tools-utils`, never here; `node sync.js` there copies them.
- `tune.js` - `pitchNear`: the pitch of a held note to about a cent. The grade reads 0.06 to 0.46 s after the attack.
- `music.js` - scales, chords, spelling, pure tuning, and `groups()`, the notes of an exercise.
- `grade.js` - `grader()`: what each note played was, and what comes next. `tally()`: first tries only.
- `ear.js` - Listening: the intervals, the questions, the guesses.
- `usb.js` (finds and opens the USB input) and `samples.js` (the piano's notes) - shared with the other bass apps: change them in
  `../cellobass-tools-utils`, then `node sync.js` there.
- `piano/` - Salamander Grand, F♯2 to F♯5 (CC-BY 3.0: keep `CREDITS.txt`), also from there.
- `sound.js` - playing the piano; the drone (song practice app's `droneStart`: sines, 1 and 5 in three octaves) and the organ.
- `app.js` - the page, what is done with the USB input's sound, the runs kept, the tuner.

## Rules worth knowing

- Any octave of the right note is accepted, so the page never says which octave to play. The one exception is the
  octave of the 1 just played, which has to be another height.
- Over two octaves (`o.octs` 2) the octave is checked: the first note of a group settles it (`S.base`). The right note in
  another octave is asked for again, not counted as a miss. All of it fits on the bass (F1 to E4) if started low (or high,
  going down), which the page says.
- Over 50 cents out is another note. With Fix misses off it is a miss and the page waits for the right one.
- The note just played, heard again, is ignored (`same`), not counted as a miss.
- The Mustang sends what it gets by Bluetooth back over USB. `leak()` warns when a steady tone comes in.

## Run and test

    python -m http.server 4187         # then http://localhost:4187/
    node tools/music-check.js          # notes, names, grading
    node tools/tune-check.js           # the pitch reader on made-up notes (about half a minute)
    node tools/tune-check.js take.wav  # and on a recording

`?any` takes any input, not only USB. `?sim` needs no instrument: `sim.pluck(midi)` sounds a note into the real listener,
`sim.judge(midi)` hands over one already read, `sim.leak(true)` sends in a steady tone.

On every change raise `BUILD` in `app.js` and `CACHE` in `sw.js`; a new file goes in `ASSETS` (`sw.js`) and `FILES` (`app.js`).
Keep personal details out of the files. Text on the page: plain sentences, British spelling, real music symbols.
