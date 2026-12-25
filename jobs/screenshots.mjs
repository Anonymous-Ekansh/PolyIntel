// Regenerate README screenshots from a running server.
// Usage: npm run build && npm start -- --hostname 127.0.0.1 --port 3000
//        TEST_URL=http://127.0.0.1:3000 npm run screenshots
import { chromium } from "playwright-core";
import { mkdirSync, statSync } from "node:fs";

const base = process.env.TEST_URL || "http://127.0.0.1:3000";
const dir = "docs/screenshots";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const shots = [
  {
    file: "forensics.png",
    path: "/investigate?day=2022-11-10&time=23:59&symbol=BC_10YEAR&peer=TC_10YEAR",
    width: 1440,
    height: 1080,
  },
  {
    file: "forensics-mobile.png",
    path: "/investigate?day=2024-04-21&time=23:59&symbol=BTC&peer=ETH&event=btc-halving",
    width: 390,
    height: 1100,
  },
  {
    file: "briefing.png",
    path: "/?view=Briefing&event=cpi-2022-11-10",
    width: 1440,
    height: 1020,
  },
  {
    file: "events.png",
    path: "/?view=Events",
    width: 1440,
    height: 900,
  },
];
try {
  for (const shot of shots) {
    const page = await browser.newPage({
      viewport: { width: shot.width, height: shot.height },
      deviceScaleFactor: 1,
    });
    await page.goto(base + shot.path, { waitUntil: "networkidle" });
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${dir}/${shot.file}` });
    await page.close();
    console.log(shot.file, statSync(`${dir}/${shot.file}`).size, "bytes");
  }
} finally {
  await browser.close();
}
