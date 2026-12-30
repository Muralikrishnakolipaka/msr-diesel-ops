"use client";

/** One tooltip for every mark that carries `data-tip`, on hover, keyboard focus or tap. */
import { useEffect, useState } from "react";

export function ChartTip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null);
  useEffect(() => {
    const show = (event: Event) => {
      const mark = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
      if (!mark) return setTip(null);
      const box = mark.getBoundingClientRect();
      const below = box.top < 90;
      // Kept clear of the screen edges, whatever the width of the mark.
      const x = Math.min(Math.max(box.left + box.width / 2, 110), window.innerWidth - 110);
      setTip({ text: mark.getAttribute("data-tip")!, x, y: below ? box.bottom + 8 : box.top - 8, below });
    };
    const hide = () => setTip(null);
    const escape = (event: KeyboardEvent) => event.key === "Escape" && hide();
    document.addEventListener("pointerover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("focusout", hide);
    document.addEventListener("keydown", escape);
    window.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("pointerover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);
  return tip && <div className={tip.below ? "charttip charttip--below" : "charttip"} role="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>;
}
