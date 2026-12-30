import { createFileRoute } from "@tanstack/react-router";
import { CalendarScreen } from "@/modules/frame";
export const Route = createFileRoute("/frame/calendar")({ component: CalendarScreen });
