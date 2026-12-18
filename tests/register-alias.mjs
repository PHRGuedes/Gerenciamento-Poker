import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const srcDir = path.resolve(process.cwd(), "src");

const VIRTUAL_MODULES = {
  "next/cache": `
    export function revalidatePath(path) {
      if (Array.isArray(globalThis.__REVALIDATED_PATHS__)) {
        globalThis.__REVALIDATED_PATHS__.push(path);
      }
    }
  `,
  "next/navigation": `
    export function redirect(url) {
      throw new Error("NEXT_REDIRECT:" + url);
    }
  `,
  "next/headers": `
    export async function cookies() {
      return { get: () => undefined, set: () => {}, delete: () => {} };
    }
    export async function headers() {
      return new Headers();
    }
  `,
  "mock:require-manager": `
    export const ACTIVE_CLUB_COOKIE = "clube_ph_active_club_id";
    export async function requireManager() {
      return globalThis.__MOCK_REQUIRE_MANAGER__();
    }
    export async function requireClubFeature(featureKey) {
      const ctx = await requireManager();
      return ctx;
    }
    export async function requireSuperAdmin() {
      return requireManager();
    }
  `,
  "mock:report-error": `
    export function captureSafeException() {}
  `,
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier === "next/cache" ||
      specifier === "next/navigation" ||
      specifier === "next/headers"
    ) {
      return { shortCircuit: true, url: `mock://${specifier}` };
    }

    if (
      specifier === "@/lib/auth/require-manager" &&
      globalThis.__USE_MOCK_REQUIRE_MANAGER__
    ) {
      return { shortCircuit: true, url: "mock://mock:require-manager" };
    }

    if (
      specifier === "@/lib/monitoring/report-error" &&
      globalThis.__USE_MOCK_REQUIRE_MANAGER__
    ) {
      return { shortCircuit: true, url: "mock://mock:report-error" };
    }

    if (specifier.startsWith("@/")) {
      const basePath = path.join(srcDir, specifier.slice(2));
      const candidates = path.extname(basePath)
        ? [basePath]
        : [`${basePath}.js`, `${basePath}.jsx`, path.join(basePath, "index.js")];
      const resolved =
        candidates.find((candidate) => existsSync(candidate)) ?? candidates[0];
      return nextResolve(pathToFileURL(resolved).href, context);
    }
    return nextResolve(specifier, context);
  },

  load(url, context, nextLoad) {
    if (url.startsWith("mock://")) {
      const key = url.slice("mock://".length);
      return {
        shortCircuit: true,
        format: "module",
        source: VIRTUAL_MODULES[key],
      };
    }
    return nextLoad(url, context);
  },
});
