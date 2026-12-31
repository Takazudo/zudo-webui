#!/usr/bin/env node
import {
  constants,
  copyFileSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

const usage =
  "Usage: create-zudo-webui <new-directory> [--webui-tarball <path>]";
const template = join(import.meta.dirname, "template");
function create([directory, option, file, ...extra]) {
  if (!option && (directory === "--help" || directory === "-h"))
    return console.log(usage);
  if (
    !directory?.trim() ||
    directory.startsWith("-") ||
    extra.length ||
    (option !== undefined &&
      (option !== "--webui-tarball" || !file?.trim() || file.startsWith("-")))
  )
    throw Error(usage);
  const app = JSON.parse(readFileSync(join(template, "app.json"), "utf8"));
  if (file) {
    if (!lstatSync(file).isFile() || !file.endsWith(".tgz"))
      throw Error("Expected a regular .tgz file");
    app.dependencies["@takazudo/zudo-webui"] = "file:" + resolve(file);
  }
  const target = resolve(directory);
  for (
    let parent = dirname(target);
    parent !== dirname(parent);
    parent = dirname(parent)
  ) {
    if (!lstatSync(parent).isDirectory())
      throw Error("Expected an existing directory without symbolic links");
  }
  // Exclusive creation rejects files, directories and dangling links alike.
  mkdirSync(target);
  for (const sub of ["pages", "src", "src/styles"])
    mkdirSync(join(target, sub));
  for (const name of [
    "mise.toml",
    "pnpm-workspace.yaml",
    "tsconfig.json",
    "zfb.config.ts",
    "pages/index.tsx",
    "src/App.tsx",
    "src/styles/global.css",
  ])
    copyFileSync(
      join(template, name),
      join(target, name),
      constants.COPYFILE_EXCL,
    );
  writeFileSync(
    join(target, "package.json"),
    JSON.stringify(app, null, 2) + "\n",
    { flag: "wx" },
  );
  console.log("Created " + target + "\nRun pnpm install and pnpm dev there.");
}
try {
  create(process.argv.slice(2));
} catch (error) {
  console.error("create-zudo-webui: " + error.message);
  process.exitCode = 1;
}
