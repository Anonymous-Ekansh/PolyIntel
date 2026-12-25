import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { path, latest, readSeed } from "../jobs/store";
import { catalog, hash } from "../jobs/sources";
import { curated } from "./catalog";
import type { Snapshot } from "./model";

export function loadDesk() {
  let data: Snapshot | null = null;
  let error = false;
  if (existsSync(path)) {
    try {
      const db = new DatabaseSync(path, { readOnly: true });
      try {
        data = latest(db);
      } finally {
        db.close();
      }
    } catch {
      error = true;
    }
  }
  const offline = !data?.batches.length;
  if (offline) data = readSeed();
  if (!data) throw Error("No snapshot available. Run npm run sync.");
  const articles = new Map(
    data.batches.flatMap((b) => b.events).map((e) => [e.url, e]),
  );
  for (const e of curated) articles.set(e.url, e);
  const events = catalog([...articles.values()], new Date()).sort((a, b) =>
    (b.time || b.date).localeCompare(a.time || a.date),
  );
  const revision = hash(JSON.stringify([data.version, events]));
  return { snapshot: data, revision, offline, events, error };
}
export type DeskData = ReturnType<typeof loadDesk>;
