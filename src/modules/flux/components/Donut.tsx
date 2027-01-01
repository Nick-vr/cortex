import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { type Mesh, Shape } from "three";
export interface Segment {
  name: string;
  color: string;
  amount: number;
}
interface Props {
  parts: Segment[];
  selected: string;
  choose: (name: string) => void;
  reduced: boolean;
}
function Slice({
  a,
  b,
  part,
  selected,
  choose,
  reduced,
}: { a: number; b: number; part: Segment } & Omit<Props, "parts">) {
  const shape = useMemo(() => {
    const s = new Shape();
    s.absarc(0, 0, 1, a, b, false);
    s.absarc(0, 0, 0.62, b, a, true);
    s.closePath();
    return s;
  }, [a, b]);
  const ref = useRef<Mesh>(null);
  const active = selected === part.name;
  useFrame((state, dt) => {
    const mesh = ref.current;
    if (!mesh) return;
    const target = active ? 0.18 : 0;
    mesh.position.z += reduced
      ? target - mesh.position.z
      : (target - mesh.position.z) * (1 - Math.exp(-dt * 12));
    if (Math.abs(target - mesh.position.z) > 0.001) state.invalidate();
  });
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: R3F mesh. Matching DOM buttons provide keyboard controls.
    <mesh
      ref={ref}
      onClick={(e) => {
        e.stopPropagation();
        choose(active ? "" : part.name);
      }}
    >
      <extrudeGeometry args={[shape, { depth: 0.17, bevelEnabled: false, curveSegments: 60 }]} />
      <meshStandardMaterial color={part.color} metalness={0.24} roughness={0.45} />
    </mesh>
  );
}
function ContextLoss({ onLost }: { onLost: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    canvas.addEventListener("webglcontextlost", onLost);
    return () => canvas.removeEventListener("webglcontextlost", onLost);
  }, [canvas, onLost]);
  return null;
}
export default function Donut({ parts, onLost, ...props }: Props & { onLost: () => void }) {
  const total = parts.reduce((s, p) => s + p.amount, 0);
  let cursor = Math.PI / 2;
  return (
    <Canvas
      orthographic
      camera={{ position: [0, 0, 5], zoom: 94 }}
      dpr={[1, 1.6]}
      frameloop="demand"
    >
      <ContextLoss onLost={onLost} />
      <ambientLight intensity={1.2} />
      <directionalLight position={[3, 5, 4]} intensity={2.2} />
      <group rotation={[-0.56, 0, 0]}>
        {parts.map((part) => {
          const a = cursor;
          cursor += (2 * Math.PI * part.amount) / total;
          return <Slice key={part.name} part={part} a={a} b={cursor} {...props} />;
        })}
      </group>
    </Canvas>
  );
}
