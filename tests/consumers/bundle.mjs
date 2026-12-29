import { build } from "esbuild";
import assert from "node:assert/strict";

const isReact = process.argv[2] === "react";
const result = await build({
  bundle: true,
  write: false,
  metafile: true,
  entryPoints: [isReact ? "react.jsx" : "preact.jsx"],
  jsx: "automatic",
  jsxImportSource: isReact ? "react" : "preact",
  alias: isReact ? {} : { react: "preact/hooks" },
  define: { "process.env.NODE_ENV": '"production"' },
  tsconfigRaw: { compilerOptions: {} },
});
for (const path of Object.keys(result.metafile.inputs)) {
  assert(
    !path.startsWith("../") &&
      !/zudo-doc|zudo-react|\/zfb|codemirror|zdtp/.test(
        path.split("node_modules/").at(-1),
      ),
    path,
  );
  if (!isReact)
    assert(!/^react\/|zudo-sg/.test(path.split("node_modules/").at(-1)), path);
}
process.stdout.write(result.outputFiles[0].text);
