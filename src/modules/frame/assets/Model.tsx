import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import type { Group } from "three";
import { Glass } from "@/shared/components/Glass";
import type { ModelProps } from "@/shared/types/module";

function applyPose(g: Group, t: number, press: number, enter: number) {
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
}

export default function Panels({ motion, reduced }: ModelProps) {
  const ref = useRef<Group>(null);
  useLayoutEffect(() => {
    if (ref.current) applyPose(ref.current, 0, motion.current.press, motion.current.enter);
  }, [motion]);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = reduced ? 0 : clock.elapsedTime * 0.54;
    applyPose(ref.current, t, motion.current.press, motion.current.enter);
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
