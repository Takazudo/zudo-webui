import "./inputs.mjs";
import { globSync, mkdirSync, writeFileSync } from "node:fs";

mkdirSync("src/styleguide", { recursive: true });
const imports = Array.from(globSync("ui/**/*.css"))
  .sort()
  .map((path) => '@import "../../' + path.replaceAll("\\", "/") + '";');
writeFileSync("src/styles/components.css", imports.join("\n") + "\n");
