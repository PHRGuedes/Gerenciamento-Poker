import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const srcDir = path.resolve(process.cwd(), "src");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const basePath = path.join(srcDir, specifier.slice(2));
      const candidates = path.extname(basePath)
        ? [basePath]
        : [`${basePath}.js`, `${basePath}.jsx`, path.join(basePath, "index.js")];
      const resolved = candidates.find((candidate) => existsSync(candidate)) ?? candidates[0];
      return nextResolve(pathToFileURL(resolved).href, context);
    }
    return nextResolve(specifier, context);
  },
});
