// Renders each mockup in chapters-and-lists.html to a PNG (needs Playwright).
const { chromium } = require("playwright");
const path = require("path");
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, colorScheme: "light" });
  await p.goto("file://" + path.join(__dirname, "chapters-and-lists.html"));
  const names = { "shot-table": "1-chapter-table", "shot-menu": "2-row-menu", "shot-trash": "3-move-to-trash", "shot-renumber": "4-numbering-switch", "shot-lists": "5-word-lists" };
  for (const [id, name] of Object.entries(names)) {
    await p.locator("#" + id).screenshot({ path: path.join(__dirname, name + ".png") });
    console.log(name);
  }
  await b.close();
})();
