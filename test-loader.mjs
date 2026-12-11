/**
 * Test-only import hook: lets the Node test runner import src/ modules written for Vite, whose relative imports
 * have no ".ts" extension. Adds ".ts" when that file exists. Loaded with `node --import ./test-loader.mjs`
 * (see the "test" script in package.json); not used by the app or the server.
 */
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !/\.[a-z]+$/.test(specifier) && context.parentURL?.startsWith("file:")) {
      const dir = dirname(fileURLToPath(context.parentURL));
      if (existsSync(join(dir, specifier + ".ts"))) return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});
