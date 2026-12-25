import { mkdirSync, writeFileSync, renameSync } from "node:fs";
import { iso, type Batch } from "../src/model";
import { fetchBatch, wait, hash, catalog } from "./sources";
import { curated } from "../src/catalog";
import {assets} from "./assets"
import { open, latest, publish, readSeed, seed } from "./store";

const flags = new Set(process.argv.slice(2));
async function sync() {
  mkdirSync(".local", { recursive: true });
  const db = open();
  try {
    const prior = latest(db);
    const initial = prior ?? readSeed();
    const batches = new Map(initial?.batches.map((b) => [b.key, b]));
    const errors: Record<string, string> = { ...initial?.errors };
    async function update(keys: string[]) {
      const fresh: Batch[] = [];
      try {
        for (const key of keys) {
          const b = key==="india"||key==="crypto"?await assets(key,batches.get(key)):await fetchBatch(key, batches.get(key));
          fresh.push(b);
          console.log(
            key,
            b.rows.length || b.events.length,
            b.rows.at(-1)?.[0] ?? "events",
          );
          await wait(500);
        }
        if (
          keys.length === 2 &&
          keys[0].startsWith("nominal") &&
          fresh[0].rows.map((r) => r[0]).join() !==
            fresh[1].rows.map((r) => r[0]).join()
        )
          throw Error("Treasury session mismatch");
        for (const b of fresh) {
          batches.set(b.key, b);
          delete errors[b.key];
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : "Unknown error";
        console.warn(keys.join(", "), reason);
        for (const key of keys) errors[key] = reason;
        if (/^HTTP (403|429|503)/.test(reason)) return false;
      }
      return true;
    }
    const year = Number(iso(new Date()).slice(0, 4));
    async function curves() {
      for (let y = 2022; y <= year; y++) {
        const keys = ["nominal-" + y, "real-" + y];
        if (
          y === year ||
          flags.has("--full") ||
          keys.some((k) => !batches.has(k) || errors[k])
        )
          if (!(await update(keys))) break;
      }
    }
    async function fx() {
      for (let y = 2022; y <= year; y++) {
        const key = "fx-" + y;
        if (
          y === year ||
          flags.has("--full") ||
          !batches.has(key) ||
          errors[key]
        )
          if (!(await update([key]))) break;
      }
    }
    async function announcements() {
      if (await update(["fed"])) await update(["press"]);
    }
    await Promise.all([curves(), fx(), announcements(),update(["india"]),update(["crypto"])]);
    batches.set("editorial", {
      key: "editorial",
      url: "src/catalog.ts",
      seen: new Date().toISOString(),
      hash: hash(JSON.stringify(curated)),
      events: catalog(curated, new Date()),
      rows: [],
    });
    const result = publish(db, [...batches.values()], errors, prior?.checked);
    console.log(
      "Publication",
      result.version,
      "rows",
      result.batches.reduce((n, b) => n + b.rows.length, 0),
    );
    if (Object.keys(errors).length) return false;
    if (flags.has("--seed")) {
      const tmp = seed + "." + process.pid + ".tmp";
      writeFileSync(tmp, JSON.stringify(result) + "\n");
      renameSync(tmp, seed);
    }
    return true;
  } finally {
    db.close();
  }
}
async function run() {
  do {
    const ok = await sync();
    if (!flags.has("--watch")) {
      if (!ok) process.exitCode = 1;
      return;
    }
    await wait(6 * 3600 * 1000);
  } while (true);
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
