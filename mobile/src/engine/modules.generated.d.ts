// Types for the generated bundle of the server's answer modules (scripts/build-engine.js writes the .js file).
type ModuleFactory = (
  module: { exports: unknown },
  exports: unknown,
  req: (name: string) => unknown,
  dirname: string,
  process: { env: Record<string, string | undefined> },
) => void;
declare const modules: Record<string, ModuleFactory>;
export default modules;
/** The online helper server from ../helper/url.txt ('' until there is one). */
export declare const HELPER_URL: string;
