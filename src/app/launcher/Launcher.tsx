import { Link, useRouter } from "@tanstack/react-router";
import { gsap } from "gsap";
import { Settings } from "lucide-react";
import { useEffect, useRef } from "react";
import { modules } from "../module-registry";
import { Wordmark } from "../Wordmark";
import "@fontsource/anton/latin-400.css";
import "./launcher.css";

export function Launcher() {
  const router = useRouter();
  const exit = useRef<gsap.core.Timeline | null>(null);
  useEffect(
    () => () => {
      exit.current?.kill();
    },
    [],
  );
  return (
    <main className="launch">
      <header>
        <h1>
          <span className="sr-only">CORTEX</span>
          <Wordmark />
        </h1>
        <Link aria-label="Settings" to="/settings">
          <Settings strokeWidth={1.75} />
        </Link>
      </header>
      <nav aria-label="Applications">
        {modules.map((m) => (
          <Link
            key={m.id}
            to={m.base}
            preload="intent"
            onClick={(event) => {
              if (
                event.ctrlKey ||
                event.shiftKey ||
                event.metaKey ||
                event.altKey ||
                matchMedia("(prefers-reduced-motion: reduce)").matches
              )
                return;
              event.preventDefault();
              if (exit.current) return;
              const panel = event.currentTarget;
              exit.current = gsap
                .timeline({
                  onComplete: () => {
                    void router.navigate({ to: m.base });
                  },
                })
                .to(panel.querySelector("svg"), { x: 12, duration: 0.22, ease: "power2.in" })
                .to(panel.closest("main"), { opacity: 0, duration: 0.19 }, 0.1);
            }}
          >
            <div className="poster">
              <img src={m.poster} alt="" draggable={false} fetchPriority="high" />
            </div>
            <div className="caption">
              <span>{m.name}</span>
              <svg
                viewBox="0 0 48 32"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
              >
                <path d="M1 16H44M30 2L44 16L30 30" />
              </svg>
            </div>
          </Link>
        ))}
      </nav>
    </main>
  );
}
