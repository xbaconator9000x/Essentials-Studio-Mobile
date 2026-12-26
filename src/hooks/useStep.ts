import { useEffect, useState } from "react";

/** Counts along with the time, for walking and icons. */
export function useStep(every: number, running = true): number {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setStep((now) => now + 1), every);
    return () => window.clearInterval(timer);
  }, [every, running]);
  return step;
}
