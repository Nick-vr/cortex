import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type Group, Vector2 } from "three";
import { Glass } from "@/shared/components/Glass";
import type { ModelProps } from "@/shared/types/module";

const tilt = [0.43, 0.28, -0.04, -0.19];
export default function Discs({ motion, reduced }: ModelProps) {
  const ref = useRef<Group>(null);
  const points = useMemo(
    () =>
      [
        [0, -6],
        [90, -6],
        [92, -5.6],
        [93, -4],
        [93, 4],
        [92, 5.6],
        [90, 6],
        [0, 6],
      ].map(([x, y]) => new Vector2(x, y)),
    [],
  );
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = reduced ? 0 : clock.elapsedTime * 0.45;
    const { press, enter } = motion.current;
    g.scale.setScalar(1 + enter * 0.22);
    g.children.forEach((disc, i) => {
      disc.position.set(
        -3,
        (1.5 - i) * (106 + press * 15) - 6 + Math.sin(t + i * 0.7) * 3,
        enter * 100,
      );
      disc.rotation.set(
        0.42 + Math.sin(t + i) * 0.035,
        i * 1.72 + Math.sin(t * 0.6 + i) * 0.17,
        (tilt[i] + Math.sin(t + i) * 0.028) * (1 - enter),
        "ZXY",
      );
    });
  });
  return (
    <group ref={ref}>
      {tilt.map((a, i) => (
        <mesh key={a} renderOrder={i}>
          <latheGeometry args={[points, 112]} />
          <Glass disc />
        </mesh>
      ))}
    </group>
  );
}
