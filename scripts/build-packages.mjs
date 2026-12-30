import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { compileCss } from "@takazudo/zfb/css";
import ts from "typescript";
import config from "../src/config/public-css.ts";

const rootDir = resolve(import.meta.dirname, "..");
const outDir = resolve(rootDir, "packages/webui/dist");
const options = {
  rootDir,
  outDir,
  declaration: true,
  noEmitOnError: true,
  strict: true,
  verbatimModuleSyntax: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  jsxImportSource: "@takazudo/zfb/zudo-react",
};
const program = ts.createProgram([resolve(rootDir, "ui/index.ts")], options);

// Both emitted graphs must resolve without a bundler's implicit index or extension lookup.
function explicitImports(context) {
  return (source) => {
    function visit(node) {
      if (
        ts.isStringLiteral(node) &&
        node.text.startsWith(".") &&
        (ts.isImportDeclaration(node.parent) ||
          ts.isExportDeclaration(node.parent)) &&
        node.parent.moduleSpecifier === node
      ) {
        const file = ts.resolveModuleName(
          node.text,
          source.fileName,
          options,
          ts.sys,
        ).resolvedModule?.resolvedFileName;
        if (!file || !file.startsWith(rootDir + sep))
          throw Error("Unexpected module " + node.text);
        const path = relative(dirname(source.fileName), file)
          .replaceAll(sep, "/")
          .replace(/\.tsx?$/, ".js");
        return ts.factory.createStringLiteral(
          path.startsWith(".") ? path : "./" + path,
        );
      }
      return ts.visitEachChild(node, visit, context);
    }
    return ts.visitNode(source, visit);
  };
}

rmSync(outDir, { recursive: true, force: true });
const result = program.emit(undefined, undefined, undefined, false, {
  after: [explicitImports],
  afterDeclarations: [explicitImports],
});
if (result.emitSkipped || result.diagnostics.length) {
  throw Error(
    ts.formatDiagnostics(result.diagnostics, {
      getCanonicalFileName: (f) => f,
      getCurrentDirectory: () => rootDir,
      getNewLine: () => "\n",
    }),
  );
}
const compile = async (input) =>
  (
    await compileCss({
      cwd: rootDir,
      input,
      config,
      noAutoSource: true,
      noDefaultHighlightStyles: true,
    })
  ).css;
// Release archives omit the generated component imports and standalone CSS.
execFileSync(process.execPath, ["scripts/styles.mjs"], { cwd: rootDir });
const style = await compile("src/styles/public.css");
const tokens = await compile("packages/webui/tokens.css");
const standalone = resolve(rootDir, "dist/zudo-ui.css");
if (
  (lstatSync(standalone, { throwIfNoEntry: false }) &&
    !readFileSync(standalone).equals(Buffer.from(style))) ||
  !style.startsWith(tokens.trimEnd())
)
  throw Error("Check public CSS inputs and rerun pnpm build:css");
writeFileSync(resolve(outDir, "style.css"), style);
writeFileSync(resolve(outDir, "tokens.css"), tokens);
