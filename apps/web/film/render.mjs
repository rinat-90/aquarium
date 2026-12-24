// Makes the film on the home page. See README.md in this folder.
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

import { END_SECONDS, FADE, FPS, HEIGHT, SHOTS, WIDTH } from './shots.ts';

const here = dirname(fileURLToPath(import.meta.url));
const output = join(here, 'output');
const footage = join(here, 'footage');
const site = join(here, '../src/assets/film');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const query = process.argv.find((argument) => argument.startsWith('?')) ?? '';
const isTrial = query !== '';
const editOnly = process.argv.includes('--edit');

function ffmpeg(...options) {
  const { status } = spawnSync('ffmpeg', ['-v', 'error', '-y', ...options], { stdio: 'inherit' });
  if (status !== 0) throw new Error('ffmpeg failed');
}

/** Opens the film page in Chrome, which sends back every frame as a picture. */
async function drawFrames() {
  rmSync(output, { recursive: true, force: true });
  for (const { id } of SHOTS) mkdirSync(join(output, id), { recursive: true });

  let finish;
  const finished = new Promise((resolve) => (finish = resolve));
  const receiver = {
    name: 'film-output',
    configureServer(server) {
      server.middlewares.use('/film-output', async (request, response) => {
        const path = request.url.slice(1);
        if (path === 'done' || path === 'failed') {
          let text = '';
          for await (const chunk of request) text += chunk;
          response.end();
          finish(path === 'done' ? null : new Error(text));
          return;
        }
        if (!/^[a-z-]+(\/\d{4})?\.(jpg|png)$/.test(path)) {
          response.writeHead(400).end();
          return;
        }
        await pipeline(request, createWriteStream(join(output, path)));
        response.end();
      });
    },
  };
  const server = await createServer({
    root: join(here, '..'),
    plugins: [receiver],
    server: { host: '127.0.0.1', port: 5199, strictPort: true, hmr: false },
  });
  await server.listen();
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--no-first-run',
      '--window-size=1920,1080',
      '--force-device-scale-factor=1',
      '--disable-background-timer-throttling',
      `--user-data-dir=${join(output, 'chrome')}`,
      `http://127.0.0.1:5199/film/index.html${query}`,
    ],
    { stdio: 'ignore' },
  );
  const error = await Promise.race([
    finished,
    new Promise((resolve) => chrome.once('exit', () => resolve(new Error('Chrome stopped')))),
  ]);
  chrome.kill();
  await server.close();
  if (error) throw error;
}

/** Puts the shots, or the real footage for them, together with the words. */
function edit() {
  const inputs = [];
  const filters = [];
  const fit = `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase,crop=${WIDTH}:${HEIGHT},fps=${FPS},setsar=1`;

  SHOTS.forEach(({ id, seconds }, i) => {
    const real = join(footage, `${id}.mp4`);
    if (existsSync(real)) inputs.push('-i', real);
    else inputs.push('-framerate', String(FPS), '-i', join(output, id, '%04d.jpg'));
    inputs.push('-loop', '1', '-framerate', String(FPS), '-t', String(seconds));
    inputs.push('-i', join(output, `${id}.png`));
    const gone = id === 'tv' ? 3.2 : seconds - FADE - 0.35;
    filters.push(
      `[${i * 2}]${fit},trim=duration=${seconds},setpts=PTS-STARTPTS,format=yuv420p[s${i}]`,
      `[${i * 2 + 1}]format=rgba,fade=in:st=${i === 0 ? 0 : 0.35}:d=0.35:alpha=1,fade=out:st=${gone}:d=0.35:alpha=1[w${i}]`,
      `[s${i}][w${i}]overlay=format=auto,format=yuv420p,settb=AVTB[v${i}]`,
    );
  });

  let previous = 'v0';
  let length = SHOTS[0].seconds;
  SHOTS.slice(1).forEach(({ seconds }, i) => {
    filters.push(
      `[${previous}][v${i + 1}]xfade=transition=fade:duration=${FADE}:offset=${(length - FADE).toFixed(3)}[x${i}]`,
    );
    previous = `x${i}`;
    length += seconds - FADE;
  });
  const end = SHOTS.length * 2;
  inputs.push('-loop', '1', '-framerate', String(FPS), '-t', length.toFixed(3));
  inputs.push('-i', join(output, 'end.png'));
  filters.push(
    `[${end}]format=rgba,fade=in:st=${(length - END_SECONDS).toFixed(3)}:d=0.6:alpha=1[e]`,
    `[${previous}][e]overlay=format=auto,format=yuv420p[film]`,
  );

  const master = join(output, 'master.mp4');
  ffmpeg(
    ...inputs,
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[film]',
    '-c:v',
    'libx264',
    '-crf',
    '12',
    '-preset',
    'medium',
    master,
  );

  const h264 = [
    '-c:v',
    'libx264',
    '-preset',
    'veryslow',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-an',
  ];
  // For sending to people: sharp, and small enough for a chat.
  ffmpeg('-i', master, ...h264, '-crf', '21', join(output, 'drawarium-film.mp4'));
  mkdirSync(site, { recursive: true });
  ffmpeg('-i', master, ...h264, '-crf', '31', join(site, 'film-large.mp4'));
  ffmpeg(
    '-i',
    master,
    '-vf',
    'scale=960:-2:flags=lanczos',
    ...h264,
    '-crf',
    '27',
    join(site, 'film-small.mp4'),
  );
  // The still picture that is there before the film plays.
  ffmpeg(
    '-ss',
    '14.2',
    '-i',
    master,
    '-frames:v',
    '1',
    '-vf',
    'scale=1280:-2:flags=lanczos',
    '-q:v',
    '4',
    join(site, 'still.jpg'),
  );
}

if (!editOnly) await drawFrames();
if (!isTrial) edit();
