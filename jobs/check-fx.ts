// Independent, optional reconciliation of the data-portal feed with the ECB XML archive.
import { readFileSync } from "node:fs";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { fields } from "../src/model";
import { download } from "./sources";
import { readSeed } from "./store";
import assert from "node:assert/strict";

async function run() {
  const snapshot = readSeed();
  if (!snapshot) throw Error("Missing reference snapshot");
  const xml = process.argv[2]
    ? readFileSync(process.argv[2], "utf8")
    : await download(
        "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml",
        fetch,
        undefined,
        12000000,
      );
  assert(
    !/<!DOCTYPE|<!ENTITY/i.test(xml) && XMLValidator.validate(xml) === true,
  );
  const archive = new XMLParser({
    removeNSPrefix: true,
    ignoreAttributes: false,
    processEntities: false,
  }).parse(xml);
  const days = new Map<string, Map<string, string>>();
  for (const day of archive.Envelope.Cube.Cube) {
    const values = new Map<string, string>();
    for (const row of day.Cube) values.set(row["@_currency"], row["@_rate"]);
    days.set(day["@_time"], values);
  }
  let n = 0;
  for (const batch of snapshot.batches.filter((b) => b.key.startsWith("fx-"))) {
    for (const [date, ...values] of batch.rows) {
      fields.fx.forEach((ccy, i) => {
        assert.equal(
          Number(days.get(date)?.get(ccy)),
          Number(values[i]),
          ccy + " " + date,
        );
        n++;
      });
    }
  }
  assert(n > 0);
  console.log(n, "ECB observations reconciled with XML");
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
