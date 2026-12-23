import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const brotli = promisify(brotliCompress);
const zip = promisify(gzip);

// Pictures and fonts are compressed already.
const TEXT = /\.(js|css|html|svg|json|webmanifest)$/;
// Below this, a compressed copy saves nothing worth having.
const MIN_BYTES = 1024;

/** Leave a .br and a .gz copy beside each text file, so the server never compresses anything. */
export async function compressBuild(dist: string): Promise<void> {
  const entries = await readdir(dist, { recursive: true, withFileTypes: true });
  await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isFile() || !TEXT.test(entry.name)) return;
      const path = join(entry.parentPath, entry.name);
      const data = await readFile(path);
      if (data.length < MIN_BYTES) return;
      const [small, compatible] = await Promise.all([
        brotli(data, { params: { [constants.BROTLI_PARAM_SIZE_HINT]: data.length } }),
        zip(data, { level: 9 }),
      ]);
      await Promise.all([writeFile(`${path}.br`, small), writeFile(`${path}.gz`, compatible)]);
    }),
  );
}
