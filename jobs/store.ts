import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync } from "node:fs";
import type { Snapshot, Batch } from "../src/model";
import { hash } from "./sources";

export const path = ".local/polyintel.sqlite";
export const seed = "data/history.json";
export function open(file = path) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS batches(
      digest TEXT PRIMARY KEY, source TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload))
    );
    CREATE TABLE IF NOT EXISTS publications(
      version TEXT PRIMARY KEY, created TEXT NOT NULL, manifest TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS checks(
      id INTEGER PRIMARY KEY, checked TEXT NOT NULL, version TEXT REFERENCES publications(version), errors TEXT NOT NULL
    );
    CREATE VIEW IF NOT EXISTS observations AS
      SELECT b.digest,b.source,json_extract(r.value,'$[0]') AS session, r.value AS row
      FROM batches b,json_each(b.payload,'$.rows') r;
  `);
  return db;
}

export function latest(db: DatabaseSync, before?: string): Snapshot | null {
  const check = db
    .prepare(
      "SELECT * FROM checks WHERE checked<=? ORDER BY checked DESC,id DESC LIMIT 1",
    )
    .get(before ?? "9999-12-31T23:59:59.999Z");
  if (!check) return null;
  const rows = db
    .prepare(
      `SELECT b.payload FROM publications p, json_each(p.manifest) m
    JOIN batches b ON b.digest=m.value WHERE p.version=? ORDER BY b.source`,
    )
    .all(check.version);
  return {
    version: String(check.version),
    checked: String(check.checked),
    errors: JSON.parse(String(check.errors)),
    batches: rows.map((r) => JSON.parse(String(r.payload))),
  };
}

export function readSeed(): Snapshot | null {
  return existsSync(seed) ? JSON.parse(readFileSync(seed, "utf8")) : null;
}
export function publish(
  db: DatabaseSync,
  batches: Batch[],
  errors: Record<string, string>,
  base?: string,
) {
  const now = new Date().toISOString();
  db.exec("BEGIN IMMEDIATE");
  try {
    const previous = latest(db);
    if (previous?.checked !== base)
      throw Error("Another import finished first. Retry.");
    const insert = db.prepare("INSERT OR IGNORE INTO batches VALUES (?,?,?)");
    const manifest = batches
      .slice()
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((b) => {
        // Ignore transport metadata and retrieval time when the normalized content is unchanged.
        const id = hash(JSON.stringify([b.key, b.url, b.rows, b.events]));
        insert.run(id, b.key, JSON.stringify(b));
        return id;
      });
    const data = JSON.stringify(manifest);
    const version = hash(data);
    db.prepare("INSERT OR IGNORE INTO publications VALUES (?,?,?)").run(
      version,
      now,
      data,
    );
    db.prepare("INSERT INTO checks(checked,version,errors) VALUES (?,?,?)").run(
      now,
      version,
      JSON.stringify(errors),
    );
    db.exec("COMMIT");
    return latest(db)!;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
