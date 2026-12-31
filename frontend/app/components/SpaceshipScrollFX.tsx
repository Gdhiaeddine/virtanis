"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Spaceship-inspired GSAP ScrollTrigger choreography for the homepage.
 * - Ultra-thin crimson scroll-progress beam at the top of the viewport
 * - Crisp upward section header & staggered card-grid reveals
 * - Subtle scroll-scrubbed parallax on decorative HUD / orbital elements
 * - Respects `prefers-reduced-motion: reduce`
 */
export default function SpaceshipScrollFX() {
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        // 1. Top scroll progress beam
        if (progressRef.current) {
          gsap.fromTo(
            progressRef.current,
            { scaleX: 0 },
            {
              scaleX: 1,
              ease: "none",
              scrollTrigger: {
                trigger: document.documentElement,
                start: "top top",
                end: "bottom bottom",
                scrub: 0.25,
              },
            }
          );
        }

        // 2. Section header reveals (all sections after Hero)
        const sections = gsap.utils.toArray<HTMLElement>(
          "main > section:not(:first-of-type)"
        );

        sections.forEach((section) => {
          const header = section.querySelector<HTMLElement>(
            ":scope > div > div:first-child"
          );
          if (header) {
            gsap.fromTo(
              header,
              { y: 32, opacity: 0 },
              {
                y: 0,
                opacity: 1,
                duration: 0.72,
                ease: "power3.out",
                clearProps: "transform",
                scrollTrigger: {
                  trigger: header,
                  start: "top 86%",
                  once: true,
                },
              }
            );
          }

          // 3. Staggered card / grid reveals within each section
          const cards = section.querySelectorAll<HTMLElement>(
            "[class*='grid'] > div, [class*='grid'] > article, [class*='faqList'] > div"
          );
          if (cards.length > 0) {
            gsap.fromTo(
              cards,
              { y: 30, scale: 0.965, opacity: 0 },
              {
                y: 0,
                scale: 1,
                opacity: 1,
                duration: 0.62,
                stagger: 0.08,
                ease: "power3.out",
                clearProps: "transform",
                scrollTrigger: {
                  trigger: cards[0],
                  start: "top 86%",
                  once: true,
                },
              }
            );
          }
        });

        // 4. Subtle Spaceship-style scroll-scrubbed depth on HUD/orbital rings
        const hudEls = gsap.utils.toArray<HTMLElement>(
          "[class*='hudCircle'], [class*='holoLine']"
        );
        hudEls.forEach((el, idx) => {
          const direction = idx % 2 === 0 ? -18 : 18;
          gsap.to(el, {
            yPercent: direction,
            ease: "none",
            scrollTrigger: {
              trigger: el.closest("section") ?? el,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.85,
            },
          });
        });
      });

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-50 h-[2px] pointer-events-none bg-transparent"
    >
      <div
        ref={progressRef}
        className="h-full w-full origin-left bg-gradient-to-r from-[#dc2626] via-[#ef4444] to-white/90 shadow-[0_0_10px_rgba(239,68,68,0.65)]"
        style={{ transform: "scaleX(0)" }}
      />
    </div>
  );
}
