import React, { useEffect, useRef } from "react";
export default function Wave({ accent, motion, progress }) {
  const ref = useRef();
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas.getContext("2d"),
      reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let frame,
      prev = -100;
    function draw(now) {
      if (motion && !reduce.matches) frame = requestAnimationFrame(draw);
      if (now - prev < 50) return;
      prev = now;
      const t = motion && !reduce.matches ? now * 0.00035 : 0;
      ctx.clearRect(0, 0, 1500, 440);
      ctx.fillStyle = accent;
      for (let j = 0; j < 56; j++) {
        let z = j / 55;
        for (let i = 0; i < 240; i++) {
          const x = i / 240,
            a = 10 * x + z * 2 + t;
          const y =
            218 +
            (z - 0.5) * 145 +
            Math.sin(a) * Math.sin(x * 3.14) * 96 +
            Math.cos(x * 15 - z * 4 - t) * 47 +
            22 * Math.sin(x * 6 + t);
          ctx.globalAlpha = Math.max(
            0,
            Math.min(
              1,
              (0.54 + progress * 0.25 + 0.35 * Math.sin(a + 1.5)) *
                Math.sin(x * Math.PI) ** 0.75,
            ),
          );
          ctx.fillRect(x * 1500, y, 2.7, 2.7);
        }
      }
    }
    draw(0);
    return () => cancelAnimationFrame(frame);
  }, [accent, motion, progress]);
  return <canvas aria-hidden="true" width="1500" height="440" ref={ref} />;
}
