import { createFileRoute } from "@tanstack/react-router";
import { SettingsScreen } from "@/modules/frame";
export const Route = createFileRoute("/frame/settings")({ component: SettingsScreen });
