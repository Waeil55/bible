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
