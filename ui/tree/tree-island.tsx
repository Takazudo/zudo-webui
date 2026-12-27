import { Island } from "@takazudo/zfb";
import TreeExample, { type ExampleProps } from "./tree-example";

/** Use from a zfb page. SG previews already run in an interactive root. */
export function TreeIsland(props: ExampleProps) {
  return (
    <Island when="load">
      <TreeExample {...props} />
    </Island>
  );
}
