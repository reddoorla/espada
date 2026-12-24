import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { createRequire, findPackageJSON } from "node:module";
import { basename, join } from "node:path";
import { imagetools } from "@zerodevx/svelte-img/vite";
import type { Plugin } from "vite";

type ImagetoolsOptions = NonNullable<Parameters<typeof imagetools>[0]>;
type SavedFile = { handle: string; name: string; base64: string };
type SavedImport = { code: string; files: SavedFile[] };
type EmittedAsset = { type: "asset"; name: string; source: Uint8Array };
type LoadContext = {
  emitFile(asset: EmittedAsset): string;
  warn(message: string): void;
  error(message: string): never;
};
type ImagetoolsLoad = (this: LoadContext, id: string) => Promise<string | null>;

const IMAGE_IMPORT = /^([^?]+\.(?:avif|gif|heif|jpeg|jpg|png|tiff|webp))\?(.+)$/;
// Greedy on purpose: a handle can hold "__" itself.
const ASSET_TOKEN = /__VITE_ASSET__([\w$]+)__/g;

function packageJsonPath(name: string, importer: string): string {
  const path = findPackageJSON(name, importer);
  if (!path) throw new Error(`image-cache: cannot find ${name}, imported from ${importer}`);
  return realpathSync(path);
}

export function installedVersions(): unknown[] {
  const svelteImg = packageJsonPath("@zerodevx/svelte-img", import.meta.url);
  const viteImagetools = packageJsonPath("vite-imagetools", svelteImg);
  const imagetoolsCore = packageJsonPath("imagetools-core", viteImagetools);
  const versions = [svelteImg, viteImagetools, imagetoolsCore].map(
    (path) => JSON.parse(readFileSync(path, "utf8")).version,
  );
  return [...versions, createRequire(viteImagetools)("sharp").versions];
}

// JSON.stringify turns all three of these into nothing, so two different option sets would share a key.
function describeOption(_name: string, value: unknown): unknown {
  const losesItsValue =
    typeof value === "function" || value instanceof URLSearchParams || value instanceof RegExp;
  return losesItsValue ? String(value) : value;
}

// An entry that cannot be read is a miss: the photo is converted again and the entry replaced.
function readSaved(entry: string): SavedImport | undefined {
  try {
    return JSON.parse(readFileSync(entry, "utf8"));
  } catch {
    return undefined;
  }
}

/**
 * `imagetools()` from svelte-img, with each import's finished files kept in
 * node_modules/.cache/svelte-img. vite-imagetools 6 has no cache, so the server
 * pass, the client pass and the a11y gate's own build each converted every photo
 * again, and on a slow runner that outlasted the gate's 300 s limit (#153).
 *
 * shortcut: an option that is a function is keyed by its source text, so a value
 * it closes over is not seen. Clear the folder after changing one.
 */
export function cachedImagetools(
  options: ImagetoolsOptions = {},
  versions: unknown[] = installedVersions(),
): Plugin {
  const plugin = imagetools(options) as Plugin;
  const convert = plugin.load as unknown as ImagetoolsLoad;
  const setup = JSON.stringify([versions, options], describeOption);

  return {
    ...plugin,
    async load(id) {
      const { command, root, json } = this.environment.config;
      const [, file, query] = IMAGE_IMPORT.exec(id) ?? [];
      // Dev serves images from memory and emits no files, so there is nothing to save.
      if (command === "serve" || !file || !existsSync(file)) {
        return convert.call(this as unknown as LoadContext, id);
      }

      const key = createHash("sha256")
        .update(JSON.stringify([setup, json.namedExports, basename(file), query]))
        .update(readFileSync(file))
        .digest("hex");
      const directory = join(root, "node_modules/.cache/svelte-img");
      const entry = join(directory, `${key}.json`);

      const saved = readSaved(entry);
      if (saved) {
        const handles = new Map(
          saved.files.map(({ handle, name, base64 }) => [
            handle,
            this.emitFile({ type: "asset", name, source: Buffer.from(base64, "base64") }),
          ]),
        );
        return saved.code.replace(
          ASSET_TOKEN,
          (_token, old) => `__VITE_ASSET__${handles.get(old)}__`,
        );
      }

      const files: SavedFile[] = [];
      const code = await convert.call(
        {
          emitFile: (asset) => {
            const handle = this.emitFile(asset);
            const base64 = Buffer.from(asset.source).toString("base64");
            files.push({ handle, name: asset.name, base64 });
            return handle;
          },
          warn: (message) => this.warn(message),
          error: (message) => this.error(message),
        },
        id,
      );
      if (code && files.length) {
        // Renamed into place, so a build running beside this one never reads half a file.
        const partial = `${entry}.${process.pid}`;
        try {
          mkdirSync(directory, { recursive: true });
          writeFileSync(partial, JSON.stringify({ code, files } satisfies SavedImport));
          renameSync(partial, entry);
        } catch (error) {
          this.warn(`image-cache: could not save ${basename(file)}: ${error}`);
        }
      }
      return code;
    },
  };
}
