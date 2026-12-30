import { createFileRoute } from "@tanstack/react-router";
import { LibraryScreen } from "@/modules/frame";
export const Route = createFileRoute("/frame/library")({ component: LibraryScreen });
