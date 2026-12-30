import { createFileRoute } from "@tanstack/react-router";
import { HistoryScreen } from "@/modules/frame";
export const Route = createFileRoute("/frame/history")({ component: HistoryScreen });
