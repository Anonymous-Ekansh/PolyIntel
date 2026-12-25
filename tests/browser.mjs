import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const base = process.env.TEST_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1020 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.setDefaultTimeout(6000);
  const button = (name) => page.getByRole("button", { name, exact: true });

  // Desk briefing: security headers, navigation and responsive layout.
  const response = await page.goto(base + "/?view=Briefing", {
    waitUntil: "networkidle",
  });
  console.log(
    response.status(),
    (await page.locator("body").innerText()).slice(0, 400),
  );
  assert.equal(response.status(), 200);
  assert.equal(response.headers()["x-content-type-options"], "nosniff");
  assert.match(
    response.headers()["content-security-policy"] ?? "",
    /frame-ancestors 'none'/,
  );
  assert.equal(await page.locator("h1").count(), 1);
  assert.equal(await page.locator("a.skip").count(), 1);
  assert.equal(await page.getByRole("button", { name: "Markets" }).count(), 0);
  await page.screenshot({ path: ".local/desktop.png" });
  for (const width of [1024, 820, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(120);
    if (width === 390)
      await page.screenshot({ path: ".local/phone.png", fullPage: true });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
  }
  await page.setViewportSize({ width: 1440, height: 1020 });

  // Portfolio scenario, local persistence and export.
  await button("Half move").click();
  assert.match(await page.locator(".scenario .quote").innerText(), /900/);
  await button("Reverse").click();
  assert.match(await page.locator(".scenario .quote").innerText(), /−/);
  await button("Edit").click();
  await button("Clear positions").click();
  await button("Add position").click();
  await page.getByLabel("Exposure 1").selectOption("BC_10YEAR");
  await page.getByLabel("Value 1").fill("10000");
  await page.getByLabel("Modified duration 1").fill("8");
  await button("Save portfolio").click();
  await page.reload({ waitUntil: "networkidle" });
  assert.match(await page.locator(".scenario .quote").innerText(), /240/);
  await button("Export brief").click();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button("Download JSON").click(),
  ]);
  const report = JSON.parse(
    (await (await file.createReadStream()).toArray()).join(""),
  );
  assert.equal(report.scenario.net, 240);
  assert.equal(report.observations.length, 14);
  assert.equal(report.researchChannels.linkedUSD, 10000);
  assert.match(report.yieldBreakdown, /−27 bp/);

  // Events, date-only timing and the link into Forensics.
  await button("Change event").click();
  await page.getByRole("searchbox").fill("growth plan");
  await page.getByRole("checkbox").check();
  assert.equal(await page.locator(".eventRow").count(), 0);
  await page.getByRole("checkbox").uncheck();
  await page.locator(".eventRow").click();
  assert.match(
    await page.locator(".scenario").innerText(),
    /Incomplete pricing/,
  );
  await page
    .getByRole("link", { name: /Inspect nearby sessions in Forensics/ })
    .click();
  await page.waitForURL(/\/investigate\?/);
  const linked = new URL(page.url());
  assert.equal(linked.searchParams.get("event"), "uk-growth");
  assert.equal(linked.searchParams.get("day"), "2022-09-24");
  assert.equal(linked.searchParams.get("symbol"), "GBP");
  assert.match(await page.locator("h1").innerText(), /EUR\/GBP/);
  assert.match(await page.locator("main").innerText(), /Time unknown/);

  // Direct desk URLs restore the tab; data modal opens and closes.
  await page.goto(base + "/?view=Portfolio", { waitUntil: "networkidle" });
  assert.match(await page.locator("main").innerText(), /10,000/);
  await button("Edit portfolio").click();
  await button("Use example").click();
  await button("Briefing").click();
  await page.locator(".utility button").first().click();
  assert.match(
    await page.getByRole("dialog").innerText(),
    /European Central Bank/,
  );
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });

  // Forensics is the default landing page.
  await page.goto(base + "/", { waitUntil: "networkidle" });
  assert.match(page.url(), /\/investigate$/);

  // US CPI case: evidence, rows modal, keyboard chart and session stepping.
  const ws = await page.goto(
    base +
      "/investigate?day=2022-11-10&time=23:59&symbol=BC_10YEAR&peer=TC_10YEAR",
    { waitUntil: "networkidle" },
  );
  assert.equal(ws.status(), 200);
  assert.match(await page.locator("h1").innerText(), /US 10Y Treasury/);
  assert.match(await page.locator("main").innerText(), /0 of 120 prior moves/);
  assert.match(await page.locator("main").innerText(), /Inside interval/);
  await button("View data").click();
  assert.match(await page.getByRole("dialog").innerText(), /3\.82%/);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.locator(".plot svg").focus();
  await page.keyboard.press("ArrowLeft");
  await page.locator(".tip").waitFor({ state: "visible" });
  await page.keyboard.press("Escape");
  await button("Later session").click();
  await page.waitForURL(/day=2022-11-14/);
  await page.getByLabel("Chart instrument").selectOption("BTC");
  await page.waitForURL(/symbol=BTC/);
  assert.match(await page.locator("h1").innerText(), /Bitcoin/);

  // Crypto halving: the UTC release sits inside the daily move after the fix.
  const crypto = await page.goto(
    base +
      "/investigate?day=2024-04-21&time=23:59&symbol=BTC&peer=ETH&event=btc-halving",
    { waitUntil: "networkidle" },
  );
  assert.equal(crypto.status(), 200);
  assert.match(await page.locator("h1").innerText(), /Bitcoin/);
  const cryptoText = await page.locator("main").innerText();
  assert.match(cryptoText, /Inside interval/);
  assert.match(cryptoText, /Bitcoin halving at block 840,000/);
  assert.match(cryptoText, /Scheduled fix/);

  // India repo summary: publication after the NAV sampling window.
  const india = await page.goto(
    base +
      "/investigate?day=2025-06-06&time=23:59&symbol=BANK&peer=NIFTY50&event=india-repo",
    { waitUntil: "networkidle" },
  );
  assert.equal(india.status(), 200);
  assert.match(await page.locator("h1").innerText(), /Nifty Bank fund/);
  const indiaText = await page.locator("main").innerText();
  assert.match(indiaText, /After interval/);
  assert.match(indiaText, /India reports a 50 bp RBI repo rate cut/);

  // Tablet and phone layout: no overflow, main content before side panels.
  for (const width of [820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(120);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
    if (width === 820) {
      const main = await page.locator(".wsMain").boundingBox();
      const side = await page.locator(".wsSide").boundingBox();
      assert(main && side && main.y < side.y);
    }
  }

  // Captured mode refuses a cursor before the bundled capture.
  const captured = await page.goto(
    base +
      "/investigate?day=2022-11-10&time=23:59&mode=captured&symbol=BC_10YEAR",
    { waitUntil: "networkidle" },
  );
  assert.equal(captured.status(), 200);
  assert.match(await page.locator("h1").innerText(), /No capture at this time/);

  console.log(errors);
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
