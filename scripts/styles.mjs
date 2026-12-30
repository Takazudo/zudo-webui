import { generateInputs } from "./inputs.mjs";
import { globSync, writeFileSync } from "node:fs";

generateInputs();
const imports = Array.from(globSync("ui/**/*.css"))
  .sort()
  .map((path) => '@import "../../' + path.replaceAll("\\", "/") + '";');
writeFileSync("src/styles/components.css", imports.join("\n") + "\n");
