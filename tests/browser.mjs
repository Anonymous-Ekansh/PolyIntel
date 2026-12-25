import { chromium } from "playwright-core";
import assert from "node:assert/strict";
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
  const response = await page.goto(
    (process.env.TEST_URL || "http://127.0.0.1:3000")+"/?view=Briefing",
    { waitUntil: "networkidle" },
  );
  console.log(
    response.status(),
    (await page.locator("body").innerText()).slice(0, 600),
  );
  assert.equal(response.status(), 200);
  const button = (name) => page.getByRole("button", { name, exact: true });
  page.setDefaultTimeout(4500);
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
  await page.setViewportSize({ width: 1280, height: 900 });
  await button("Inspect the day’s markets").click();
  assert.equal(await page.getByLabel("Market date").inputValue(), "2022-09-23");
  await page.getByLabel("Market date").fill("2022-11-10");
  await page.getByLabel("Chart instrument").selectOption("BC_2YEAR");
  await button("View data").click();
  assert.match(await page.getByRole("dialog").innerText(), /4.34%/);
  await page.keyboard.press("Escape");
  await button("Portfolio").click();
  assert.match(await page.locator("main").innerText(), /10,000/);
  await button("Edit portfolio").click();
  await button("Use example").click();
  await button("Briefing").click();
  await page.locator(".utility button").first().click();
  assert.match(
    await page.getByRole("dialog").innerText(),
    /European Central Bank/,
  );
  const base = process.env.TEST_URL || "http://127.0.0.1:3000";
  await page.goto(base + "/", { waitUntil: "networkidle" });
  assert.match(page.url(), /\/investigate/);
  const ws = await page.goto(
    base +
      "/investigate?day=2022-11-10&time=23:59&symbol=BC_10YEAR&peer=TC_10YEAR",
    { waitUntil: "networkidle" },
  );
  assert.equal(ws.status(), 200);
  assert.match(await page.locator("h1").innerText(), /US 10Y Treasury/);
  assert.match(await page.locator("main").innerText(), /0 of 120 prior moves/);
  assert.match(await page.locator("main").innerText(), /Inside interval/);
  await button("Later session").click();
  await page.waitForURL(/day=2022-11-14/);
  await page.getByLabel("Chart instrument").selectOption("BTC");
  await page.waitForURL(/symbol=BTC/);
  assert.match(await page.locator("h1").innerText(), /Bitcoin/);
  for (const width of [820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(120);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
  }
  console.log(errors);
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
