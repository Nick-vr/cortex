import { createFileRoute } from "@tanstack/react-router";
import { Payments } from "@/modules/flux";
export const Route = createFileRoute("/flux/")({ component: Payments });
