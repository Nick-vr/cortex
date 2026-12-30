import { createFileRoute } from "@tanstack/react-router";
import { Launcher } from "@/app/launcher/Launcher";
export const Route = createFileRoute("/")({ component: Launcher });
