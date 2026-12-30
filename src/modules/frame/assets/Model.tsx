import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { Glass } from "@/shared/components/Glass";
import type { ModelProps } from "@/shared/types/module";
export default function Panels({ motion, reduced }: ModelProps) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = reduced ? 0 : clock.elapsedTime * 0.54;
    const { press, enter } = motion.current;
    g.scale.setScalar(1 + enter * 0.23);
    g.children.forEach((pane, i) => {
      const j = i - 1.5;
      pane.position.set(
        13 + j * (28 + press * 7),
        -j * 16 + Math.sin(t + i * 0.48) * 3,
        j * 39 + enter * 120,
      );
      pane.rotation.set(
        0.41 + Math.sin(t * 0.8 + i) * 0.016,
        0.87 + Math.sin(t * 0.7 + i) * 0.022 - enter * 0.13,
        0,
        "XYZ",
      );
    });
  });
  return (
    <group ref={ref}>
      {[0, 1, 2, 3].map((i) => (
        <group key={i}>
          <RoundedBox args={[136, 340, 8]} radius={2.2} smoothness={3} renderOrder={i}>
            <Glass />
          </RoundedBox>
        </group>
      ))}
    </group>
  );
}
