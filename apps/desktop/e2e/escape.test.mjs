import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer as createNetServer } from "node:net";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("..", import.meta.url));

const tool = (id, title) => ({
  id,
  title,
  category: "Developer tools",
  description: `${title} does one thing well.`,
  url: `https://zsync.eu/${id}/`,
  links: [],
  categories: ["Developer tools"],
  added: "2026-10-01",
  retired: false,
  video: null,
  artifacts: [
    {
      project_id: id,
      url: `https://zsync.eu/${id}/releases/${title}_1.0.0_amd64.deb`,
      filename: `${title}_1.0.0_amd64.deb`,
      os: "linux",
      arch: "x64",
      kind: "deb",
      version: "1.0.0",
      size: 1_000_000,
      sha256: null,
      source: "link",
    },
  ],
  version: "1.0.0",
  releaseNotes: null,
  released: null,
  crawledAt: 1_792_516_713,
  recommended: null,
  installed: null,
});

const library = {
  host: { os: "linux", arch: "x64", linuxFamily: "arch", name: "Test", video: false },
  projects: [tool("zalpha", "ZAlpha"), tool("zbeta", "ZBeta"), tool("zgamma", "ZGamma")],
  fetchedAt: 1_792_517_013,
  crawling: null,
  catalogueError: null,
};

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createNetServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

let server;
let browser;
let page;

before(async () => {
  const port = await freePort();
  server = await createServer({
    root,
    configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
    logLevel: "silent",
    server: { port, strictPort: true, hmr: false },
  });
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.ZL_CHROMIUM || undefined });
  page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/mock-library.json") return route.fulfill({ json: library });
    if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") return route.abort();
    return route.continue();
  });
  await page.goto(`http://localhost:${port}/#noadmin&fx=off`);
  await page.locator(".tool").first().waitFor();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

const back = () => page.getByRole("button", { name: "Back", exact: true });

async function openTool() {
  await page.locator(".tool").first().click();
  await back().waitFor();
}

async function staysOnToolPage() {
  await page.waitForTimeout(400);
  assert.equal(await back().count(), 1, "the tool page should still be open");
}

test("the Back button shows its Esc key", async () => {
  await openTool();
  assert.equal(await back().getAttribute("aria-keyshortcuts"), "Escape");
  assert.match(await back().innerText(), /Esc/);
  await back().click();
  await back().waitFor({ state: "detached" });
});

test("Esc on a tool page goes back", async () => {
  await openTool();
  await page.keyboard.press("Escape");
  await back().waitFor({ state: "detached", timeout: 3000 });
  await page.locator(".tool").first().waitFor();
});

test("Esc goes back while a button on the tool page has focus", async () => {
  await openTool();
  await back().focus();
  await page.keyboard.press("Escape");
  await back().waitFor({ state: "detached", timeout: 3000 });
});

test("Esc with the right-click menu open only closes the menu", async () => {
  await openTool();
  await back().locator("xpath=ancestor::div[contains(@class, 'page')][1]").click({ button: "right", position: { x: 700, y: 600 } });
  const menu = page.getByRole("menu");
  await menu.waitFor();
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "detached", timeout: 3000 });
  await staysOnToolPage();
  await page.keyboard.press("Escape");
  await back().waitFor({ state: "detached", timeout: 3000 });
});
