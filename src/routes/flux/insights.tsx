import { createFileRoute } from "@tanstack/react-router";
import { Insights } from "@/modules/flux";
export const Route = createFileRoute("/flux/insights")({ component: Insights });
