/**
 * Node ESM loader: adds .ts extension to bare-extension relative imports so that
 * src/ modules written for Vite (which don't require extensions) can be imported
 * directly by the Node test runner.
 *
 * Usage: node --loader ./test-loader.mjs --test src/lib/askClient.test.ts
 * The package.json "test" script already passes this loader for the files that need it.
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith(".") && !/\.[a-z]+$/.test(specifier) && context.parentURL) {
    const dir = dirname(fileURLToPath(context.parentURL));
    if (existsSync(join(dir, specifier + ".ts"))) {
      return nextResolve(specifier + ".ts", context);
    }
  }
  return nextResolve(specifier, context);
}
