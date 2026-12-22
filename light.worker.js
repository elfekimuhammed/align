// The light on its own thread: Stage.js sends it a canvas and calls.
import { createLight } from "./Light.js";
let light = null;
onmessage = ({ data: [name, ...args] }) => {
  if (name !== "canvas") return light?.[name](...args);
  const [canvas, level] = args;
  light = createLight(canvas, {
    level,
    fail: () => postMessage(["fail"]),
    onLevel: (n) => postMessage(["level", n]),
  });
  if (!light) postMessage(["fail"]);
};
