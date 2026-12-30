import { createFileRoute } from "@tanstack/react-router";
import { Account } from "@/app/settings/Account";
export const Route = createFileRoute("/settings")({ component: Account });
