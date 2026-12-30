// Creates server/.env, or adds any settings an older .env is missing. Existing values are kept.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const target = new URL('../server/.env', import.meta.url);
const example = readFileSync(new URL('../server/.env.example', import.meta.url), 'utf8')
  .replace('replace-me', randomBytes(32).toString('hex'));

if (!existsSync(target)) {
  writeFileSync(target, example);
  console.log('Created server/.env');
} else {
  const current = readFileSync(target, 'utf8');
  const has = (key) => new RegExp(`^${key}=`, 'm').test(current);
  const missing = example.split(/\r?\n/).filter((line) => /^[A-Z_]+=/.test(line) && !has(line.split('=')[0]));
  if (missing.length) writeFileSync(target, `${current.trimEnd()}\n${missing.join('\n')}\n`);
  console.log(missing.length ? `Added ${missing.length} settings to server/.env` : 'server/.env is up to date');
}
