const { chromium } = require("playwright");
const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs");
const root = path.resolve(".");
const errors = [];
async function run() {
  const b = await chromium.launch({
    headless: true,
    args: ["--enable-unsafe-swiftshader"],
  });
  async function page(
    f = "index.html",
    width = 860,
    initial = {},
    tz = "Asia/Shanghai",
  ) {
    let p = await b.newPage({
      viewport: { width, height: 800 },
      timezoneId: tz,
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => errors.push(e.message));
    // Serve only repository files. Block external scripts and network calls.
    await p.route("**/*", (route) => {
      let url = new URL(route.request().url());
      let file = path.resolve(root, "." + decodeURIComponent(url.pathname));
      if (
        url.hostname !== "localhost" ||
        !file.startsWith(root + path.sep) ||
        !fs.existsSync(file) ||
        !fs.statSync(file).isFile()
      )
        return route.abort();
      return route.fulfill({ path: file });
    });
    await p.addInitScript((values) => {
      for (const [k, v] of Object.entries(values)) localStorage.setItem(k, v);
    }, initial);
    await p.goto("http://localhost/" + f);
    return p;
  }
  try {
    let overlap = false;
    let p = await page("index.html", 1440);
    await p.waitForSelector("canvas.gl", { timeout: 15000 });
    await p.waitForTimeout(4000);
    await p.locator("#btnPick").click();
    for (let x of [540, 540, 620]) {
      await p.mouse.click(x, 380);
      await p.waitForTimeout(250);
      let hint = await p.locator("#hint").textContent();
      if (x === 540 && hint.includes("重合")) overlap = true;
      console.log(hint);
    }
    assert(await p.locator("#profile").isVisible());
    assert(overlap);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
