import type { ReactNode } from "react";
import { cn } from "@/modules/frame/lib/utils";

export function RootScreen({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("screen-root", className)}>{children}</div>;
}

export function SecondaryScreen({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn("screen-secondary", className)}>{children}</div>;
}

export function DetailScreen({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("screen-detail", className)}>{children}</div>;
}
