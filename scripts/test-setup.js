// Loaded before the unit tests (see "npm test" in package.json).
//
// The app is bundled by Vite, which does two things Node's own loader does not:
//  1. lets source files import each other without a file extension
//     (e.g. `import { supabase } from "../lib/supabaseClient"`), and
//  2. provides `import.meta.env` (VITE_* variables, MODE, PROD, DEV).
// These hooks reproduce both, so app modules can be imported in tests unchanged.
import { registerHooks } from "node:module";

const TEST_ENV = JSON.stringify({ MODE: "test", DEV: true, PROD: false, SSR: false, BASE_URL: "/" });

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      const isRelative = specifier.startsWith("./") || specifier.startsWith("../");
      if (error?.code !== "ERR_MODULE_NOT_FOUND" || !isRelative || /\.[cm]?jsx?$/.test(specifier)) throw error;
      return nextResolve(`${specifier}.js`, context);
    }
  },
  load(url, context, nextLoad) {
    const result = nextLoad(url, context);
    const isAppSource = url.startsWith("file:") && /\/src\/.+\.js$/.test(url) && !url.includes("/node_modules/");
    if (!isAppSource || result.format !== "module") return result;

    const source = String(result.source);
    if (!source.includes("import.meta.env")) return result;
    return { ...result, source: `import.meta.env ??= ${TEST_ENV};\n${source}` };
  },
});
