import { createDecipheriv, createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const secret = process.env.PAGES_CONTENT_KEY;
if (!/^[0-9a-f]{64}$/.test(secret ?? '')) throw Error('Missing publication key');
const key = Buffer.from(secret, 'hex');
function open(name) {
  const file = join('sealed', name);
  if (!lstatSync(file).isFile()) throw Error('Invalid package entry');
  const data = readFileSync(file);
  const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  cipher.setAAD(Buffer.from(name));
  cipher.setAuthTag(data.subarray(12, 28));
  return gunzipSync(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]));
}

const site = 'Kexin-personal-channel';
const dir = join('output', site);
const revision = process.env.GITHUB_SHA;
if (!/^[0-9a-f]{40}$/.test(revision ?? '')) throw Error('Missing release revision');
if (!lstatSync('sealed').isDirectory()) throw Error('Invalid release directory');
mkdirSync('output');
const files = JSON.parse(open('manifest').toString('utf8'));
for (const [file, id] of files) {
  if (!/^(?:[\w-]+\/)*[\w-]+\.(html|js|css|svg|png|jpg|woff2|mp4|json|geojson|txt)$/.test(file)
      || !/^[0-9a-f]{64}$/.test(id)) throw Error('Invalid release entry');
  const data = open(id);
  if (createHash('sha256').update(data).digest('hex') !== id) throw Error('Release content mismatch');
  const target = join(dir, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data, { flag: 'wx' });
}
if (!readFileSync(join(dir, 'index.html'), 'utf8').includes('/' + site + '/assets/')) {
  throw Error('Incorrect base URL');
}
writeFileSync('output/index.html', '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kexin</title><a href="/' + site + '/">Kexin</a></html>');
for (const path of ['output', dir]) writeFileSync(join(path, 'pages-release.txt'), revision + '\n', { flag: 'wx' });
console.log('Verified %d files.', files.length);
