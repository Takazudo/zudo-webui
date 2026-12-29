import { toSVG } from "@takazudo/zudo-icons/svg";
import down from "@takazudo/zudo-icons/styles/rounded/icons/chevron-down";
import right from "@takazudo/zudo-icons/styles/rounded/icons/chevron-right";
import { useState } from "react";

function Button({ busy, onClick }) {
  return (
    <button
      type="button"
      className="zui-button"
      data-tone="primary"
      disabled={busy}
      aria-busy={busy}
      onClick={onClick}
    >
      {busy ? "保存中…" : "保存"}
    </button>
  );
}

// Small framework adapters for the public markup contract. Production uses ui/tree.
function Tree() {
  const [open, setOpen] = useState(true);
  return (
    <nav className="zui-tree" aria-label="目次">
      <ul>
        <li>
          <div className="zui-tree-row">
            <a href="#guide">
              <span className="zui-tree-text">手引き</span>
            </a>
            <button
              type="button"
              aria-controls="chapters"
              aria-expanded={open}
              aria-label={open ? "手引きを折りたたむ" : "手引きを展開"}
              className="zui-tree-toggle"
              onClick={() => setOpen(!open)}
            >
              <span
                className="zui-tree-mark"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: toSVG(open ? down : right) }}
              />
            </button>
          </div>
          <ul id="chapters" hidden={!open}>
            <li>
              <div className="zui-tree-row">
                <a href="#layout" aria-current="page">
                  <span className="zui-tree-text">組版</span>
                </a>
              </div>
            </li>
          </ul>
        </li>
      </ul>
    </nav>
  );
}

export function Controls({ busy = false }) {
  const [count, setCount] = useState(0);
  return (
    <section data-density="compact">
      <Tree />
      <Button busy={busy} onClick={() => setCount(count + 1)} />
      <output>{count}</output>
    </section>
  );
}
