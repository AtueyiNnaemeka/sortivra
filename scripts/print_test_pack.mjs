// Print docs/testing/test-pack.html to test-pack.pdf with the Chrome that Playwright already uses.
// Usage: node scripts/print_test_pack.mjs   (uses frontend/node_modules/@playwright/test)
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// resolve Playwright from frontend/node_modules, wherever this script is run from
const require = createRequire(path.join(root, "frontend", "package.json"));
const { chromium } = require("@playwright/test");
const dir = path.join(root, "docs", "testing");
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
await page.goto("file://" + path.join(dir, "test-pack.html"));
await page.pdf({ path: path.join(dir, "test-pack.pdf"), format: "A4", landscape: true, printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log("wrote", path.join(dir, "test-pack.pdf"));
