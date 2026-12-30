import { createFileRoute } from "@tanstack/react-router";
import { Schedules } from "@/modules/flux";
export const Route = createFileRoute("/flux/schedules")({ component: Schedules });
