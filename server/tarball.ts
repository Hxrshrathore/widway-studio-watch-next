import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PKG_DIR = path.resolve(process.cwd(), 'packages/wid-way-next-watch');
const PKG_VERSION = '1.0.0';
const PKG_NAME = '@wideway-studio/next-watch';

function createTarHeader(entryPath: string, size: number, mode = 0o644): Buffer {
  const header = Buffer.alloc(512, 0);
  const nameBytes = Buffer.from(entryPath, 'utf8');
  nameBytes.copy(header, 0, 0, Math.min(100, nameBytes.length));

  const writeOctal = (val: number, offset: number, length: number) => {
    const str = val.toString(8).padStart(length - 1, '0') + '\0';
    Buffer.from(str, 'ascii').copy(header, offset);
  };

  writeOctal(mode, 100, 8);
  writeOctal(0, 108, 8); // uid
  writeOctal(0, 116, 8); // gid
  writeOctal(size, 124, 12);
  writeOctal(Math.floor(Date.now() / 1000), 136, 12);
  header.fill(0x20, 148, 156); // checksum placeholder spaces
  header[156] = 0x30; // '0' regular file
  Buffer.from('ustar\0', 'ascii').copy(header, 257);
  Buffer.from('00', 'ascii').copy(header, 263);

  let sum = 0;
  for (let i = 0; i < 512; i++) sum += header[i];
  const chkStr = sum.toString(8).padStart(6, '0') + '\0 ';
  Buffer.from(chkStr, 'ascii').copy(header, 148);
  return header;
}

function collectFiles(dir: string, baseRel = ''): Array<{ relPath: string; content: Buffer; mode: number }> {
  const results: Array<{ relPath: string; content: Buffer; mode: number }> = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = baseRel ? `${baseRel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, rel));
    } else if (entry.isFile()) {
      const content = fs.readFileSync(full);
      const isBin = rel.startsWith('bin/') || entry.name.endsWith('.mjs') && content.toString('utf8', 0, 20).startsWith('#!');
      results.push({ relPath: rel, content, mode: isBin ? 0o755 : 0o644 });
    }
  }
  return results;
}

export interface BuiltTarball {
  buffer: Buffer;
  shasum: string;
  integrity: string;
  size: number;
  files: string[];
  version: string;
  name: string;
}

let cachedTarball: BuiltTarball | null = null;

export function buildPackageTarball(): BuiltTarball {
  if (cachedTarball && process.env.NODE_ENV === 'production') return cachedTarball;
  const files = collectFiles(PKG_DIR);
  const chunks: Buffer[] = [];
  for (const f of files) {
    chunks.push(createTarHeader(`package/${f.relPath}`, f.content.length, f.mode));
    chunks.push(f.content);
    const remainder = f.content.length % 512;
    if (remainder !== 0) {
      chunks.push(Buffer.alloc(512 - remainder, 0));
    }
  }
  // End-of-archive marker (two 512-byte zero blocks)
  chunks.push(Buffer.alloc(1024, 0));

  const tarBuffer = Buffer.concat(chunks);
  const tgzBuffer = zlib.gzipSync(tarBuffer, { level: 9 });
  const shasum = crypto.createHash('sha1').update(tgzBuffer).digest('hex');
  const sha512 = crypto.createHash('sha512').update(tgzBuffer).digest('base64');

  cachedTarball = {
    buffer: tgzBuffer,
    shasum,
    integrity: `sha512-${sha512}`,
    size: tgzBuffer.length,
    files: files.map((f) => f.relPath),
    version: PKG_VERSION,
    name: PKG_NAME,
  };
  return cachedTarball;
}

export function buildPackument(origin: string) {
  const tb = buildPackageTarball();
  const tarballUrl = `${origin.replace(/\/$/, '')}/registry/@wideway-studio/next-watch/-/@wideway-studio/next-watch-${PKG_VERSION}.tgz`;
  return {
    name: PKG_NAME,
    'dist-tags': { latest: PKG_VERSION },
    description: 'Zero-script Next.js & npm hidden dependency watcher built by Wideway Studio (Ranchi).',
    readme: 'Install via `npm i @wideway-studio/next-watch` using your next-watch registry URL (Wideway Studio · https://wideway-studio.vercel.app/).',
    versions: {
      [PKG_VERSION]: {
        name: PKG_NAME,
        version: PKG_VERSION,
        description: 'Zero-script Next.js & npm hidden dependency watcher built by Wideway Studio (Ranchi).',
        type: 'module',
        main: './index.mjs',
        bin: {
          'next-watch': './bin/widway.mjs',
          widway: './bin/widway.mjs',
          'wid-way-watch': './bin/widway.mjs',
        },
        license: 'MIT',
        dist: {
          shasum: tb.shasum,
          integrity: tb.integrity,
          tarball: tarballUrl,
        },
      },
    },
  };
}
