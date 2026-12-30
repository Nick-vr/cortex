import { createFileRoute } from "@tanstack/react-router";
import { HomeScreen } from "@/modules/frame";
export const Route = createFileRoute("/frame/")({ component: HomeScreen });
