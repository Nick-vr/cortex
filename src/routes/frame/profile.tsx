import { createFileRoute } from "@tanstack/react-router";
import { ProfileScreen } from "@/modules/frame";
export const Route = createFileRoute("/frame/profile")({ component: ProfileScreen });
