import { mkdir, readFile, writeFile } from 'node:fs/promises';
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
const local = (railroad: Railroad) => `.cache/${path(railroad)}`;

export async function readSaved(railroad: Railroad): Promise<Saved | undefined> {
  let file: Uint8Array;
  if (online()) {
    const found = await get(path(railroad), { access: 'private', useCache: false });
    if (found?.statusCode !== 200) return;
    file = new Uint8Array(await new Response(found.stream).arrayBuffer());
  } else {
    try { file = await readFile(local(railroad)); } catch { return; }
  }
  return JSON.parse(gunzipSync(file).toString());
}

export async function writeSaved(railroad: Railroad, saved: Saved): Promise<void> {
  const file = gzipSync(JSON.stringify(saved));
  if (online()) {
    await put(path(railroad), file, { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/gzip' });
  } else {
    await mkdir('.cache/schedules', { recursive: true });
    await writeFile(local(railroad), file);
  }
}
