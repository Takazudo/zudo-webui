export const palettes = [
  ["陶器", "#f1e5ce", "#1e3337", "#c55b39", "#648d9c", "#d9a140"],
  ["藍染", "#e1e6e6", "#102434", "#193957", "#487491", "#a1bcc6"],
  ["活版", "#f4f2ee", "#222222", "#666666", "#a7a7a7", "#d2d2d0"],
  ["木立", "#ebe9d9", "#273829", "#597858", "#acbe90", "#c17e44"],
];
export const motifs = [
  "アーチ",
  "重なる円",
  "斜めの帯",
  "花びら",
  "市松",
  "タイル",
];
// Only bounded numbers and authored colors enter the SVG. The download and
// the on-screen image use precisely the same source, including the viewBox.
export function artwork(
  seed: number,
  rows: number,
  motif: number,
  palette: number,
) {
  const [, paper, ...colors] = palettes[palette];
  let value = seed;
  function choose(count: number) {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return Math.floor((count * value) / 4294967296);
  }
  const unit = 800 / rows;
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">';
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < rows * 1.5; x++) {
      const angle = 90 * choose(4);
      const color = choose(4);
      const ink = colors[color];
      const accent = colors[(color + 1 + choose(3)) % 4];
      const reversed = choose(100) > 76;
      const ground = motif === 0 && reversed ? ink : paper;
      const arc = (radius: number, fill: string) =>
        '<path fill="' +
        fill +
        '" d="M0 0h' +
        radius +
        "a" +
        radius +
        " " +
        radius +
        " 0 0 1 -" +
        radius +
        " " +
        radius +
        'Z"/>';
      const shape = [
        arc(100, reversed ? paper : ink) +
          arc(70, ground) +
          arc(41, reversed ? paper : accent) +
          (reversed
            ? ""
            : '<circle cx="83" cy="83" r="12" fill="' + accent + '"/>'),
        '<circle cx="36" cy="36" r="36"/><circle cx="64" cy="64" r="36" fill="' +
          accent +
          '"/>',
        '<path d="M0 50L50 0H100L0 100Z"/><path d="M50 100L100 50V100Z" fill="' +
          accent +
          '"/>',
        '<path d="M0 0Q100 0 100 100Q0 100 0 0Z"/><circle cx="50" cy="50" r="16" fill="' +
          accent +
          '"/>',
        '<path d="M0 0H50V50H0ZM50 50H100V100H50Z"/>',
        '<path d="M0 50L50 0L100 50L50 100Z"/><rect x="33" y="33" width="34" height="34" fill="' +
          accent +
          '"/>',
      ][motif];
      svg +=
        '<g transform="translate(' +
        unit * x +
        " " +
        unit * y +
        ") scale(" +
        unit / 100 +
        ") rotate(" +
        angle +
        ' 50 50)" fill="' +
        ink +
        '"><rect width="100.12" height="100.12" fill="' +
        ground +
        '"/>' +
        shape +
        "</g>";
    }
  return svg + "</svg>";
}
