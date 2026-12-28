// image-cache.ts keeps svelte-img's converted photos between builds (#153). A
// cache that is wrong ships the wrong photo with a green build, so these run
// real Vite builds over one small photo. They need no browser.
import { test, expect } from "@playwright/test";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { build, createServer, type InlineConfig, type Rolldown, type ViteDevServer } from "vite";
import { cachedImagetools, installedVersions } from "../image-cache";

type Setup = Parameters<typeof cachedImagetools>;
type Output = { code: string; images: { name: string; bytes: string }[] };

async function writePhoto(root: string, name: string, color: string): Promise<void> {
  const photo = sharp({ create: { width: 64, height: 48, channels: 3, background: color } });
  writeFileSync(join(root, name), await photo.jpeg().toBuffer());
}

let root: string;

// Outside the project: Vite gives a root without a package.json the cache folder
// of the nearest one above it, so under test-results/ the dev server below would
// replace the smoke specs' own node_modules/.vite while they run.
test.beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "image-cache-"));
  await writePhoto(root, "photo.jpg", "#aa3311");
  writeFileSync(join(root, "entry.js"), `export { default } from "./photo.jpg?as=run";`);
});

test.afterEach(() => rmSync(root, { recursive: true, force: true }));

function config(root: string, ...setup: Setup): InlineConfig {
  return { root, configFile: false, logLevel: "silent", plugins: [cachedImagetools(...setup)] };
}

async function run(root: string, ...setup: Setup): Promise<Output> {
  const result = (await build({
    ...config(root, ...setup),
    build: {
      write: false,
      assetsInlineLimit: 0,
      lib: { entry: join(root, "entry.js"), formats: ["es"], fileName: "entry" },
    },
  })) as Rolldown.RolldownOutput[];
  const output = result.flatMap((bundle) => bundle.output);
  return {
    code: output.flatMap((file) => (file.type === "chunk" ? [file.code] : [])).join("\n"),
    images: output
      .flatMap((file) =>
        file.type === "asset"
          ? [{ name: file.fileName, bytes: Buffer.from(file.source).toString("base64") }]
          : [],
      )
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** One module and what its image addresses answer, from a dev server. */
async function dev(root: string, module: string) {
  const server = await createServer({
    ...config(root),
    cacheDir: join(root, "vite-cache"),
    server: { port: 0 },
  });
  open.push(server);
  await server.listen();
  const origin = server.resolvedUrls?.local[0];
  if (!origin) throw new Error("the dev server gave no address");
  const code = await (await fetch(new URL(module, origin))).text();
  const get = async (path: string) => {
    const image = await fetch(new URL(path, origin));
    return { type: image.headers.get("content-type") ?? "", body: await image.text() };
  };
  return { code, get };
}
const open: ViteDevServer[] = [];
test.afterEach(() => Promise.all(open.splice(0).map((server) => server.close())));

const cacheFolder = (root: string) => join(root, "node_modules/.cache/svelte-img");
const entries = (root: string) => readdirSync(cacheFolder(root));

test("a second build gives the same files and code, read from the cache", async () => {
  const first = await run(root);
  expect(first.images).toHaveLength(3);
  for (const { name } of first.images) expect(first.code).toContain(name);
  expect(first.code).not.toContain("__VITE_ASSET__");
  expect(entries(root)).toHaveLength(1);

  expect(await run(root)).toEqual(first);
  expect(entries(root)).toHaveLength(1);

  const entry = join(cacheFolder(root), entries(root)[0]);
  const saved = JSON.parse(readFileSync(entry, "utf8"));
  saved.files[0].base64 = Buffer.from("from the cache").toString("base64");
  writeFileSync(entry, JSON.stringify(saved));
  const third = await run(root);
  expect(third.images.map(({ bytes }) => Buffer.from(bytes, "base64").toString())).toContain(
    "from the cache",
  );
});

test("a saved handle that holds two underscores still finds its file", async () => {
  const first = await run(root);
  const entry = join(cacheFolder(root), entries(root)[0]);
  const saved = readFileSync(entry, "utf8");
  const [{ handle }] = JSON.parse(saved).files;
  writeFileSync(entry, saved.replaceAll(handle, "a__b$c"));
  expect(await run(root)).toEqual(first);
});

test("a damaged entry is replaced, and a cache that cannot be written does not stop a build", async () => {
  const first = await run(root);
  const entry = join(cacheFolder(root), entries(root)[0]);
  const good = readFileSync(entry, "utf8");
  writeFileSync(entry, good.slice(0, 200));
  expect(await run(root)).toEqual(first);
  expect(JSON.parse(readFileSync(entry, "utf8")).files).toHaveLength(3);

  rmSync(cacheFolder(root), { recursive: true });
  writeFileSync(cacheFolder(root), "a file where the folder should be");
  expect(await run(root)).toEqual(first);
});

test("a changed photo, import or option is converted again", async () => {
  const first = await run(root);

  await writePhoto(root, "photo.jpg", "#1133aa");
  const recolored = await run(root);
  expect(recolored.images).not.toEqual(first.images);
  expect(entries(root)).toHaveLength(2);

  writeFileSync(join(root, "entry.js"), `export { default } from "./photo.jpg?as=run&w=32";`);
  expect((await run(root)).images).not.toEqual(recolored.images);
  expect(entries(root)).toHaveLength(3);

  const narrow = (width: string): Setup[0] => ({
    runDefaultDirectives: new URLSearchParams(`w=${width}&format=webp`),
  });
  writeFileSync(join(root, "entry.js"), `export { default } from "./photo.jpg?as=run";`);
  const at16 = await run(root, narrow("16"));
  const at24 = await run(root, narrow("24"));
  expect(at16.images).toHaveLength(1);
  expect(at24.images).toHaveLength(1);
  expect(at24.images).not.toEqual(at16.images);
  expect(entries(root)).toHaveLength(5);
});

test("options that differ only in a function do not share an entry", async () => {
  await run(root, { extendOutputFormats: (formats) => formats });
  await run(root, { extendOutputFormats: (formats) => ({ ...formats }) });
  expect(entries(root)).toHaveLength(2);
});

test("a different version of a package that converts photos converts them again", async () => {
  const [svelteImg, viteImagetools, imagetoolsCore, sharpVersions] = installedVersions();
  const lockfile = readFileSync("pnpm-lock.yaml", "utf8");
  expect(lockfile).toContain(`'@zerodevx/svelte-img@${svelteImg}'`);
  expect(lockfile).toContain(`vite-imagetools@${viteImagetools}:`);
  expect(lockfile).toContain(`imagetools-core@${imagetoolsCore}:`);
  expect(lockfile).toContain(`sharp@${(sharpVersions as typeof sharp.versions).sharp}:`);
  expect(sharpVersions).toHaveProperty("vips");

  await run(root);
  await run(root, {}, ["0.0.0", viteImagetools, imagetoolsCore, sharpVersions]);
  expect(entries(root)).toHaveLength(2);
});

test("two photos with the same bytes keep their own names", async () => {
  await run(root);
  await writePhoto(root, "twin.jpg", "#aa3311");
  writeFileSync(join(root, "entry.js"), `export { default } from "./twin.jpg?as=run";`);
  for (const { name } of (await run(root)).images) expect(name).toContain("twin");
});

test("builds running side by side agree and leave no partial file", async () => {
  const [first, ...others] = await Promise.all([run(root), run(root), run(root), run(root)]);
  for (const other of others) expect(other).toEqual(first);
  expect(await run(root)).toEqual(first);
  expect(entries(root)).toEqual([expect.stringMatching(/^[0-9a-f]{64}\.json$/)]);
});

// The first load of a page in dev used to convert its photos on the spot, which
// timed the smoke tests out on a slow runner (#159).
test("dev after a build serves what the build saved", async () => {
  await run(root);
  const entry = join(cacheFolder(root), entries(root)[0]);
  const saved = JSON.parse(readFileSync(entry, "utf8"));
  saved.files.forEach((file: { base64: string }, i: number) => {
    file.base64 = Buffer.from(`from the cache ${i}`).toString("base64");
  });
  writeFileSync(entry, JSON.stringify(saved));
  const { code, get } = await dev(root, "/photo.jpg?import&as=run");
  const sources = [...new Set(code.match(/\/@imagetools\/[0-9a-f]+/g))];
  expect(sources, code).toHaveLength(3);
  expect(code).not.toContain("__VITE_ASSET__");
  // Clearing the folder is how a stale entry is dropped; the running server goes on.
  rmSync(cacheFolder(root), { recursive: true });
  const bodies = [];
  for (const src of sources) {
    const image = await get(src);
    expect(image.type).toMatch(/^image\/(avif|webp|jpeg|jpg)$/);
    bodies.push(image.body);
  }
  expect(bodies.sort()).toEqual(["from the cache 0", "from the cache 1", "from the cache 2"]);
});

test("dev converts a photo no build has saved, and saves nothing", async () => {
  const { code, get } = await dev(root, "/photo.jpg?import&as=run");
  const src = /\/@imagetools\/[0-9a-f]+/.exec(code)?.[0];
  expect(src, code).toBeTruthy();
  expect((await get(src!)).type).toMatch(/^image\//);
  expect(existsSync(cacheFolder(root))).toBe(false);
});

test("dev after a build serves the photo itself and leaves the cache alone", async () => {
  await run(root);
  const before = entries(root);
  const server = await createServer({
    ...config(root),
    cacheDir: join(root, "vite-cache"),
    server: { port: 0 },
  });
  try {
    await server.listen();
    const origin = server.resolvedUrls?.local[0];
    if (!origin) throw new Error("the dev server gave no address");
    const code = await (await fetch(new URL("/photo.jpg?import&as=run", origin))).text();
    const src = /\/@imagetools\/[0-9a-f]+/.exec(code)?.[0];
    expect(src, code).toBeTruthy();
    const image = await fetch(new URL(src!, origin));
    expect(image.headers.get("content-type")).toMatch(/^image\//);
    expect((await image.arrayBuffer()).byteLength).toBeGreaterThan(0);
  } finally {
    await server.close();
  }
  expect(entries(root)).toEqual(before);
});
