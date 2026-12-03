import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";

export default function AnimatedNumber({ value, format = (number) => number.toLocaleString("en-IN"), duration = 650 }) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const previous = useRef(value);

  useEffect(() => {
    if (reduceMotion) {
      previous.current = value;
      setDisplay(value);
      return undefined;
    }

    const startValue = previous.current;
    const difference = value - startValue;
    const startedAt = performance.now();
    let frame;
    const update = (now) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      setDisplay(startValue + difference * eased);
      if (progress < 1) frame = requestAnimationFrame(update);
      else previous.current = value;
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [duration, reduceMotion, value]);

  return <>{format(display)}</>;
}
