import { createFileRoute } from "@tanstack/react-router";
import { MovieDetailScreen } from "@/modules/frame";
export const Route = createFileRoute("/frame/movie/$movieId")({ component: MovieDetailScreen });
