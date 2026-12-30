// Page-scoped styles for the SSG shell. The shared UI CSS is already in the host bundle.
export const styles = `
.ex {
  margin: 0;
  background: var(--color-zui-bg);
  color: var(--color-zui-fg);
  --_line: 1px solid var(--color-zui-border);
}
.ex [hidden] {
  display: none !important;
}
.ex a {
  color: var(--color-zui-link);
  text-decoration: underline;
  text-underline-offset: 0.23em;
}
.ex-bar :is(h1, h2) {
  font: 400 1.22rem/1.4 var(--font-zui-display);
}
.ex-main,
.ex-frame,
[data-region="work"],
.ex-edit,
.ex-preview {
  display: flex;
  flex-direction: column;
  min-block-size: 0;
}
.ex-main {
  height: 100dvh;
  min-height: 34rem;
}
.ex-bar,
.ex-actions,
.ex-tabs,
.ex-bar label,
.ex-check,
.ex-swatches {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-zui-ui-item);
}
.ex-bar,
.ex-foot,
.ex-tabs {
  padding: var(--spacing-zui-ui-group) var(--spacing-zui-ui-inset);
  border-bottom: var(--_line);
  gap: var(--spacing-zui-ui-group);
}
/* A wrapped toolbar must reserve its actual height, including touch targets. */
.ex-bar,
.ex-foot,
.ex-tabs {
  flex-shrink: 0;
}
.ex-bar > .ex-actions,
.ex-bar > .ex-tabs {
  margin-inline-start: auto;
}
.ex-bar .ex-tabs {
  padding: 0;
  border: 0;
}
.ex-main > nav,
.ex-main > footer,
.ex-foot {
  background: var(--color-zui-panel);
}
.ex-main > footer,
.ex-foot {
  font-size: var(--text-zui-ui-small);
  border-top: var(--_line);
  border-bottom: 0;
  color: var(--color-zui-muted);
}
.ex-main > footer {
  border-bottom: 0;
}
.ex-main > footer a {
  display: inline-flex;
  align-items: center;
  min-height: max(var(--size-zui-ui-touch), 1.25rem);
}
.ex-frames,
.ex-layout,
.ex-panes {
  display: flex;
  flex: 1;
  min-height: 0;
  min-width: 0;
}
.ex .ex-frame {
  --_line: 1px solid var(--color-zui-border);
  container: app / inline-size;
  flex: 1;
  min-width: 0;
  background: var(--color-zui-bg);
  font-size: 1rem;
}
.ex-frame > *:not(dialog) {
  font-size: var(--text-zui-ui-label);
}
.ex-frame + .ex-frame,
.ex-preview:not(:first-child) {
  border-inline-start: var(--_line);
}
.ex-frame > header {
  min-height: 3rem;
}
.ex-frame h2:not(.zui-prose *, .zui-dialog *) {
  color: var(--color-zui-link);
}
.ex-frame > nav {
  display: none;
}
.ex .ex-frame > header h2 {
  font-size: 1.15rem;
}
.ex-main > nav a {
  min-block-size: var(--size-zui-ui-touch);
  display: inline-flex;
  align-items: center;
}
.ex-layout > * {
  min-width: 0;
  overflow: auto;
  scroll-padding: 0.5rem;
}
.ex-layout > aside {
  width: 15rem;
  flex: none;
  padding: var(--spacing-zui-ui-inset);
  background: var(--color-zui-panel);
  border-inline-end: var(--_line);
}
.ex-layout > aside > * + *,
.ex .zui-dialog-body > * + *,
.ex-comments > * + * {
  margin-block-start: var(--spacing-zui-ui-group);
}
.ex-layout > aside > .ex-row + .ex-row {
  margin-block-start: var(--spacing-zui-ui-item);
}
.ex-layout > aside:last-child {
  width: 17.75rem;
  background: var(--color-zui-bg);
  border-inline-start: var(--_line);
  border-inline-end: 0;
}
.ex-layout h3 {
  font-weight: 560;
  font-size: 1em;
  padding-block: var(--spacing-zui-ui-item);
}
.ex-layout [data-region="work"] {
  flex: 1;
}
.ex [data-region]:focus-visible {
  outline-offset: -0.22rem;
}
.ex :is(input:not([type="checkbox"]), textarea, select) {
  display: block;
  border: 1px solid var(--color-zui-field-border);
  border-radius: var(--radius-zui-action);
  background: var(--color-zui-bg);
  color: inherit;
  min-height: max(var(--size-zui-ui-control), var(--size-zui-ui-touch));
  padding: 0.12em 0.5em;
  max-width: 100%;
  font: inherit;
}
.ex :is(input:not([type="checkbox"]), textarea) {
  width: 100%;
  margin-block-start: var(--spacing-zui-ui-item);
}
.ex :is(input, select) {
  accent-color: var(--color-zui-primary);
}
.ex label:not(.ex-bar label, .ex-edit, .ex-check) {
  display: block;
}
.ex .ex-check {
  min-height: max(var(--size-zui-ui-row), var(--size-zui-ui-touch));
}
.ex-tabs button,
.ex-row {
  background: none;
  color: inherit;
  font: inherit;
  border: 0;
  text-align: start;
  cursor: pointer;
  padding: 0.2em 0.55em;
  min-height: max(var(--size-zui-ui-row), var(--size-zui-ui-touch));
  border-radius: var(--radius-zui-action);
}
.ex-tabs {
  gap: 0;
}
.ex-tabs button {
  min-width: var(--size-zui-ui-touch);
  border: var(--_line);
  min-height: max(var(--size-zui-ui-control), var(--size-zui-ui-touch));
}
.ex-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-zui-ui-item);
}
.ex-row:hover,
.ex-tabs button:hover {
  background: var(--color-zui-hover);
}
.ex-row[aria-current],
.ex-row[aria-pressed="true"],
.ex-tabs button[aria-pressed="true"] {
  background: var(--color-zui-selection);
  color: var(--color-zui-on-selection);
  font-weight: 600;
}
.ex-panes {
  min-height: 12rem;
}
.ex-edit,
.ex-preview {
  flex: 1;
  min-width: 0;
}
.ex-edit {
  flex: 0.88;
  background: var(--color-zui-panel);
}
.ex-edit > span,
.ex-preview > div,
.ex-foot {
  font-size: var(--text-zui-ui-meta);
  color: var(--color-zui-muted);
  padding: var(--spacing-zui-ui-group) var(--spacing-zui-ui-inset);
  border-bottom: var(--_line);
}
.ex .ex-edit textarea {
  resize: none;
  flex: 1;
  border: 0;
  outline-offset: -0.2rem;
  background: transparent;
  padding: 1.125rem;
  margin: 0;
  font:
    0.90625rem/1.86 monospace,
    "Noto Sans JP Variable",
    sans-serif;
}
.ex-reader,
.ex-preview article {
  flex: 1;
  overflow: auto;
  min-height: 0;
}
.ex .zui-prose {
  padding: 1.4rem;
  max-width: 46rem;
  margin: auto;
}
.ex-preview .zui-prose {
  width: 100%;
  margin: 0 auto;
}
.ex .zui-prose > h1 {
  font-size: 1.82em;
  line-height: 1.45;
  margin-block: 0 1em;
}
.ex .zui-prose > p,
.ex-comments p {
  white-space: pre-wrap;
}
.ex .zui-prose > p + p {
  margin-block-start: 1em;
}
.ex-kicker,
.ex-byline,
.ex figcaption {
  font: 400 var(--text-zui-ui-label)/1.6 var(--font-zui-sans);
  color: var(--color-zui-muted);
  padding-bottom: 1em;
}
.ex-byline,
.ex-comments {
  border-bottom: var(--_line);
}
.ex-comments {
  border-top: var(--_line);
  padding-block: 1em;
}
.ex-reply {
  display: grid;
  justify-items: start;
  gap: var(--spacing-zui-ui-item);
}
.ex-reply label {
  width: 100%;
}
.ex-reader figure {
  font-size: 1rem;
  padding: 1rem;
  background: var(--color-zui-panel);
  border: var(--_line);
}
.ex-reader svg,
.ex-art svg,
.ex-gallery svg {
  display: block;
  width: 100%;
  height: auto;
}
.ex-frame[data-prose="125"] {
  --text-zui-prose-body: 1.328125rem;
}
.ex-frame[data-prose="150"] {
  --text-zui-prose-body: 1.59375rem;
}
.ex-gallery {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-zui-ui-group);
}
.ex-gallery button {
  display: block;
  text-align: center;
  min-width: 0;
  padding: var(--spacing-zui-ui-item);
}
.ex-swatches {
  gap: 0;
}
.ex-swatches span {
  width: 1.15em;
  height: 1.15em;
}
.ex-surface {
  display: flex;
  flex: 1;
  min-height: 12rem;
  overflow: auto;
  background: var(--color-zui-panel);
  background-image: radial-gradient(
    var(--color-zui-border) 0.055rem,
    transparent 0.055rem
  );
  background-size: 1rem 1rem;
}
.ex-art,
.ex-map-size {
  margin: auto;
  flex: none;
}
.ex-map-size {
  overflow: clip;
}
.ex-map {
  position: relative;
  transform-origin: 0 0;
  width: 706px;
  height: 549px;
  color: var(--color-zui-field-border);
}
.ex-node {
  position: absolute;
  display: grid;
  text-align: left;
  width: 182px;
  height: 62px;
  border: 1px solid var(--color-zui-field-border);
  border-radius: 0;
  background: var(--color-zui-bg);
  color: var(--color-zui-fg);
  padding: 7px 12px;
  font: 400 15px/1.3 var(--font-zui-sans);
  cursor: pointer;
}
.ex-node small {
  font: 12px/1.4 monospace;
}
.ex-node[aria-pressed="true"] {
  background: var(--color-zui-selection);
  color: var(--color-zui-on-selection);
  border-color: var(--color-zui-primary);
  box-shadow: inset 0 0 0 1px var(--color-zui-primary);
}
@container app (max-width:67em) {
  .ex-frame:has([data-region="tools"]) > nav {
    display: flex;
  }
  .ex-frame > nav [data-tab="list"],
  .ex-layout > [data-region="tools"] {
    display: none;
  }
  .ex-frame[data-panel="tools"] .ex-layout > [data-region="tools"] {
    display: block;
    flex: 1;
  }
  .ex-frame[data-panel="tools"] [data-region="work"] {
    display: none;
  }
}
@container app (max-width:55em) {
  .ex-frame > nav,
  .ex-frame > nav [data-tab="list"] {
    display: flex;
  }
  .ex-layout > [data-region="list"],
  .ex-frame[data-panel="list"] [data-region="work"] {
    display: none;
  }
  .ex-frame[data-panel="list"] .ex-layout > [data-region="list"] {
    display: block;
    flex: 1;
  }
}
@container app (max-width:34em) {
  .ex-panes {
    flex-direction: column;
    overflow: auto;
  }
  .ex .ex-frame > header h2 {
    font-size: 1rem;
  }
  .ex-edit,
  .ex-preview {
    min-height: 11rem;
  }
  .ex-bar {
    padding-inline: var(--spacing-zui-ui-group);
  }
  .ex .zui-prose {
    padding: 1rem;
  }
}
@media (max-width: 55em) {
  /* At browser zoom the chrome alone can exceed the viewport. Give each
     panel a useful scrollport and let the document grow around it. */
  .ex-main {
    height: auto;
    min-height: 100dvh;
  }
  .ex-frames {
    flex-direction: column;
  }
  .ex-frames,
  .ex .ex-frame {
    flex: 1 0 auto;
  }
  .ex-layout {
    flex: 1 0 24rem;
    min-height: 24rem;
  }
  .ex-frames:has(.ex-frame + .ex-frame:not([hidden])) .ex-frame {
    min-height: max(35rem, 85dvh);
  }
}
.zui-envelope {
  background: var(--color-zui-panel);
  padding: 1rem 1.28rem 1.25rem;
  margin: 1.25rem 0;
  border: 1px solid var(--color-zui-border);
}
.zui-envelope svg {
  display: block;
  width: 100%;
  height: auto;
  max-height: 16rem;
}
.zui-envelope path {
  fill: none;
  stroke-linecap: round;
  stroke-width: 2.5;
  stroke: var(--color-zui-muted);
}
.zui-envelope .zui-grid {
  stroke: var(--color-zui-field-border);
  stroke-width: 0.85;
  stroke-dasharray: 3 5;
}
.zui-envelope[data-current="attack"] [data-stage="attack"],
.zui-envelope[data-current="decay"] [data-stage="decay"],
.zui-envelope[data-current="release"] [data-stage="release"] {
  stroke: var(--color-zui-link);
  stroke-width: 5;
}
.zui-envelope text {
  font: 400 0.9375rem var(--font-zui-display);
  fill: var(--color-zui-muted);
}
`;
