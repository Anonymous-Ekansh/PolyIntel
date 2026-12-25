import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { path, latest, readSeed } from "../jobs/store";
import { catalog, hash } from "../jobs/sources";
import { curated } from "./catalog";
import type { Snapshot } from "./model";

export function loadDesk() {
  const desk = readDesk();
  if (!desk) throw Error("No snapshot available. Run npm run sync.");
  return desk;
}

// Captures may use only the manifest available by the requested instant.
export function readDesk(before?: string) {
  let data: Snapshot | null = null;
  let error = false;
  if (existsSync(path)) {
    try {
      const db = new DatabaseSync(path, { readOnly: true });
      try {
        data = latest(db, before);
      } finally {
        db.close();
      }
    } catch {
      error = true;
    }
  }
  const offline = !data?.batches.length;
  if (offline) data = readSeed();
  if (!data || (before && data.checked > before)) return null;
  const articles = new Map<string, (typeof curated)[number]>();
  // Official RSS clocks override the index. Preserve reviewed summaries and IDs.
  for (const key of ["press", "fed", "editorial"]) {
    const batch = data.batches.find((b) => b.key === key);
    for (const e of batch?.events ?? []) articles.set(e.url, e);
  }
  if (!before) for (const e of curated) articles.set(e.url, e);
  const events = (
    articles.size ? catalog([...articles.values()], new Date()) : []
  ).sort((a, b) => (b.time || b.date).localeCompare(a.time || a.date));
  const revision = hash(JSON.stringify([data.version, events]));
  return { snapshot: data, revision, offline, events, error };
}
export type DeskData = ReturnType<typeof loadDesk>;
