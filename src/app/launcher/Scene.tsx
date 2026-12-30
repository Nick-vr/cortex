import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { ModelProps } from "@/shared/types/module";
import { modules } from "../module-registry";

const objects = modules.map((m) => lazy(m.model));
interface Props {
  motions: ModelProps["motion"][];
  reduced: boolean;
  onReady: () => void;
  onFail: () => void;
}
function Stage({ motions, reduced, onReady, onFail }: Props) {
  const {
    size: { width, height },
    gl,
    setDpr,
  } = useThree();
  const unit = Math.min(width / modules.length / 309, height / 1241);
  const frames = useRef(0);
  const slow = useRef(0);
  useFrame((_, dt) => {
    if (++frames.current > 20 && dt > 0.026 && ++slow.current === 20) setDpr(1);
  });
  useEffect(() => {
    onReady();
    const canvas = gl.domElement;
    canvas.addEventListener("webglcontextlost", onFail);
    return () => canvas.removeEventListener("webglcontextlost", onFail);
  }, [onReady, onFail, gl]);
  return objects.map((Model, i) => (
    <group
      key={modules[i].id}
      position={[width * ((i + 0.5) / objects.length - 0.5), height * 0.057, 0]}
      scale={unit}
    >
      <Model motion={motions[i]} reduced={reduced} />
    </group>
  ));
}
export default function Scene(props: Props) {
  const [paused, set] = useState(document.hidden);
  useEffect(() => {
    const update = () => set(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return (
    <div className="stage">
      <Canvas
        orthographic
        camera={{ position: [0, 0, 1200], near: 1, far: 3000, zoom: 1 }}
        dpr={[1, 1.8]}
        frameloop={paused ? "never" : props.reduced ? "demand" : "always"}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      >
        <Suspense fallback={null}>
          <Stage {...props} />
        </Suspense>
      </Canvas>
    </div>
  );
}
