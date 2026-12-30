export function Chart({ current }: { current?: string }) {
  return (
    <figure class="zui-envelope" data-current={current}>
      <svg
        viewBox="0 0 570 180"
        role="img"
        aria-label="音量の変化。急に上がり、少し下がってしばらく保ち、緩やかに消える。"
      >
        <path
          class="zui-grid"
          d="M22 20 V151 H547 M22 57H548 M22 103H548 M98 18V151 M217 18V151 M378 18V151"
        />
        <path d="M22 151L98 19Q126 85 217 85H378Q405 151 547 151" />
        <path data-stage="attack" d="M22 151L98 19" />
        <path data-stage="decay" d="M98 19Q126 85 217 85" />
        <path data-stage="release" d="M378 85Q405 151 547 151" />
        <text x="29" y="173">
          Attack
        </text>
        <text x="123" y="173">
          Decay
        </text>
        <text x="250" y="173">
          Sustain
        </text>
        <text x="414" y="173">
          Release
        </text>
      </svg>
    </figure>
  );
}
