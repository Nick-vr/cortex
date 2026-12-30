import { Component, type ReactNode } from "react";
export class RenderBoundary extends Component<{ children: ReactNode; onFail?: () => void }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch() {
    this.props.onFail?.();
  }
  render() {
    return this.state.broken ? null : this.props.children;
  }
}
export function webgl() {
  try {
    const ctx = document.createElement("canvas").getContext("webgl2");
    ctx?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!ctx;
  } catch {
    return false;
  }
}
