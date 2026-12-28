import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { get, put } from '@vercel/blob';
import type { Railroad } from '../types.ts';
import type { Timetable } from './build.ts';

/** A railroad's last good schedules. */
export interface Saved extends Timetable {
  /** Which places and rules the trips were worked out with. */
  version: string;
  /** The railroad's own mark for this copy of its file, so an unchanged one isn't downloaded again. */
  etag?: string;
  /** When the railroad last confirmed these are current, in milliseconds. */
  checked: number;
}

/** One file per railroad, replaced whole, so its dates and trips always match. */
const path = (railroad: Railroad) => `schedules/${railroad}.json.gz`;
const online = () => !!process.env.VERCEL;

/** Reads a file from the private store, or from `.cache` on your own computer. */
export async function readStored(name: string): Promise<Uint8Array | undefined> {
  if (online()) {
    const found = await get(name, { access: 'private', useCache: false });
    if (found?.statusCode !== 200) return;
    return new Uint8Array(await new Response(found.stream).arrayBuffer());
  }
  try { return await readFile(`.cache/${name}`); } catch { return; }
}

export async function writeStored(name: string, file: Buffer, contentType: string): Promise<void> {
  if (online()) {
    await put(name, file, { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType });
  } else {
    await mkdir(dirname(`.cache/${name}`), { recursive: true });
    await writeFile(`.cache/${name}`, file, { mode: 0o600 });
  }
}

export async function readSaved(railroad: Railroad): Promise<Saved | undefined> {
  const file = await readStored(path(railroad));
  return file && JSON.parse(gunzipSync(file).toString());
}

export async function writeSaved(railroad: Railroad, saved: Saved): Promise<void> {
  await writeStored(path(railroad), gzipSync(JSON.stringify(saved)), 'application/gzip');
}
