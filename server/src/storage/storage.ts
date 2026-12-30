import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { env } from '../config/env.js';

/** To move to S3 or similar, write another version of this interface and change the export below. */
export interface Storage {
  save(key: string, data: Buffer): Promise<void>;
  open(key: string): Promise<Readable | undefined>;
  remove(key: string): Promise<void>;
}

export class LocalStorage implements Storage {
  private readonly root: string;
  constructor(root: string) {
    this.root = path.resolve(root);
  }

  private resolve(key: string) {
    const file = path.resolve(this.root, key);
    if (!file.startsWith(this.root + path.sep)) throw new Error('Storage key is outside the storage folder');
    return file;
  }

  async save(key: string, data: Buffer) {
    const file = this.resolve(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data, { flag: 'wx' });
  }

  async open(key: string) {
    const file = this.resolve(key);
    return (await stat(file).catch(() => undefined)) ? createReadStream(file) : undefined;
  }

  async remove(key: string) {
    await rm(this.resolve(key), { force: true });
  }
}

export const storage: Storage = new LocalStorage(env.STORAGE_DIR);
