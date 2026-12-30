import { Link, useRouter } from "@tanstack/react-router";
import { gsap } from "gsap";
import { ArrowUp, Settings } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { RenderBoundary, webgl } from "@/shared/components/RenderBoundary";
import { modules } from "../module-registry";
import "./launcher.css";

const Scene = lazy(() => import("./Scene"));
let returning = "";
export function Launcher() {
  const router = useRouter();
  const [supported, setSupported] = useState(webgl);
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [motions] = useState(() =>
    modules.map((m) => ({
      current: { press: 0, enter: !reduced && returning === m.id ? 0.55 : 0 },
    })),
  );
  const busy = useRef(false);
  const root = useRef<HTMLElement>(null);
  const handleReady = useCallback(() => setReady(true), []);
  const handleFail = useCallback(() => setSupported(false), []);

  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    function change() {
      setReduced(mq.matches);
    }
    mq.addEventListener("change", change);
    const el = root.current;
    return () => {
      mq.removeEventListener("change", change);
      if (el) gsap.killTweensOf(el);
      for (const motion of motions) gsap.killTweensOf(motion.current);
    };
  }, [motions]);

  useEffect(() => {
    if (!ready) return;
    returning = "";
    for (const motion of motions) {
      if (motion.current.enter > 0) {
        gsap.to(motion.current, { enter: 0, duration: 0.42, ease: "power3.out", overwrite: true });
      }
    }
  }, [ready, motions]);

  function press(i: number, value: number) {
    if (!reduced && !busy.current)
      gsap.to(motions[i].current, { press: value, duration: 0.24, overwrite: "auto" });
  }
  return (
    <main className="launch" ref={root}>
      <header>
        <h1>CORTEX</h1>
        <Link aria-label="Settings" to="/settings">
          <Settings strokeWidth={1.4} />
        </Link>
      </header>
      <div className="rail">
        <div
          className="strip"
          style={{ minWidth: modules.length > 2 ? modules.length * 170 : undefined }}
        >
          <nav style={{ gridTemplateColumns: `repeat(${modules.length},1fr)` }}>
            {modules.map((m, i) => (
              <Link
                key={m.id}
                to={m.base}
                preload="intent"
                onPointerDown={() => press(i, 1)}
                onPointerLeave={() => press(i, 0)}
                onPointerUp={() => press(i, 0)}
                onPointerCancel={() => press(i, 0)}
                onClick={(e) => {
                  if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey || reduced) return;
                  e.preventDefault();
                  if (busy.current) return;
                  busy.current = true;
                  returning = m.id;
                  gsap.to(motions[i].current, {
                    press: 1,
                    enter: 1,
                    duration: 0.36,
                    ease: "power2.inOut",
                    overwrite: true,
                  });
                  gsap.to(root.current, {
                    opacity: 0,
                    delay: 0.16,
                    duration: 0.2,
                    onComplete: () => {
                      void router.navigate({ to: m.base });
                    },
                  });
                }}
              >
                <div className="still" style={{ opacity: supported ? 0 : 1 }}>
                  <m.presentation />
                </div>
                <span>
                  <ArrowUp strokeWidth={1.45} />
                  {m.name}
                </span>
              </Link>
            ))}
          </nav>
          {supported && (
            <RenderBoundary onFail={handleFail}>
              <Suspense fallback={null}>
                <Scene
                  motions={motions}
                  reduced={reduced}
                  ready={ready}
                  onReady={handleReady}
                  onFail={handleFail}
                />
              </Suspense>
            </RenderBoundary>
          )}
        </div>
      </div>
    </main>
  );
}
