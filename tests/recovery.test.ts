import assert from "node:assert/strict";
import test from "node:test";
import { mkdirSync, mkdtempSync, rmSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadDesk } from "../src/read";
import { replay } from "../src/replay";
import { open, publish, readSeed, seed } from "../jobs/store";
import { history } from "../src/analysis";

test("a clean installation boots from the archive and a partial outage preserves the same briefing", () => {
  const root = process.cwd();
  const temp = mkdtempSync(join(tmpdir(), "polyintel-test-"));
  try {
    process.chdir(temp);
    mkdirSync("data");
    copyFileSync(join(root, seed), seed);
    const bundled = loadDesk();
    assert(bundled.offline);
    assert.equal(bundled.error, false);
    assert(bundled.events.length >= 12);
    assert.equal(
      history(bundled.snapshot).BC_10YEAR.find((p) => p.day === "2022-11-10")
        ?.value,
      3.82,
    );
    mkdirSync(".local");
    const db = open();
    try {
      const degraded = publish(db, bundled.snapshot.batches, {
        "fx-2026": "HTTP 429",
      });
      const desk = loadDesk();
      assert.equal(desk.offline, false);
      assert.equal(desk.revision, bundled.revision);
      assert.equal(desk.snapshot.errors["fx-2026"], "HTTP 429");
      publish(db, bundled.snapshot.batches, {}, degraded.checked);
      const restored = loadDesk();
      assert.equal(restored.revision, bundled.revision);
      assert.deepEqual(restored.snapshot.errors, {});
    } finally {
      db.close();
    }
  } finally {
    process.chdir(root);
    rmSync(temp, { recursive: true, force: true });
  }
});

test("captured replay is unavailable before the bundled publication check", () => {
  const root = process.cwd();
  const temp = mkdtempSync(join(tmpdir(), "polyintel-capture-"));
  try {
    process.chdir(temp);
    mkdirSync("data");
    copyFileSync(join(root, seed), seed);
    const data = readSeed()!;
    const before = new Date(Date.parse(data.checked) - 1);
    assert.equal(replay(before, true, false), null);
    assert(replay(before, false, false));
    const captured = replay(new Date(data.checked), true, false)!;
    assert.equal(captured.view.capture, data.checked);
    assert.equal(captured.health, null);
    assert.equal(
      captured.view.events.some((e) => e.id === "cpi-2022-11-10"),
      true,
    );
  } finally {
    process.chdir(root);
    rmSync(temp, { recursive: true, force: true });
  }
});
