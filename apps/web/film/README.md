# The film on the home page

Twenty seconds: a fish is drawn on paper, photographed, and swims on the TV.

The table, the phone and the living room are drawn by a computer. The fish is cut out
of its paper by the app's own scanner, and the aquarium on the TV is the real one.

## Put in real footage

Save a clip in `film/footage`, named after the shot it replaces:

| File       | Shows                                | Uses the first |
| ---------- | ------------------------------------ | -------------- |
| `draw.mp4` | Drawing the fish on paper            | 5.2 seconds    |
| `scan.mp4` | Taking the photo with a phone        | 4.9 seconds    |
| `tv.mp4`   | The fish arriving and swimming on TV | 10.7 seconds   |

Film with the phone held sideways. One clip is enough to start: the other shots stay as
they are, and the words are added to all of them. A clip must be at least that long.
Then make the film again (below). `footage` is not in git.

## Make the film

Needs Google Chrome and ffmpeg. From `apps/web`:

```sh
API_PROXY_TARGET=https://drawarium.app node film/render.mjs
```

It takes a minute or two, and writes the two sizes for the site and the still picture to
`src/assets/film`, and a sharper one for sending to people to `film/output/drawarium-film.mp4`.

- `node film/render.mjs --edit` only puts the shots together again.
- `node film/render.mjs '?every=24'` draws a few frames for a quick look.
- `CHROME=/path/to/chrome` if Chrome is somewhere else.
- The words and lengths are in `shots.ts`.
