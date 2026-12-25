"use client";

import { useEffect } from "react";

/** Lets sections rise into place once. Without script nothing is ever hidden. */
export function Reveal() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.remove("is-waiting");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );

    for (const el of document.querySelectorAll("[data-reveal]")) {
      if (el.getBoundingClientRect().top < innerHeight) continue;
      el.classList.add("is-waiting");
      observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  return null;
}
