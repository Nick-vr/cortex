import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";

export function SectionHeader({
  title,
  to,
  search,
  onPress,
}: {
  title: string;
  to?: string;
  search?: Record<string, unknown>;
  onPress?: () => void;
}) {
  const content = (
    <>
      <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
      {(to || onPress) && <ChevronRight size={18} className="text-ink-mute" />}
    </>
  );

  const classes =
    "flex items-center justify-between px-4 pb-3 pt-6 active:opacity-70 transition-opacity duration-150";

  if (to) {
    return (
      <Link to={to} search={search as never} className={classes}>
        {content}
      </Link>
    );
  }
  if (onPress) {
    return (
      <button type="button" onClick={onPress} className={`${classes} w-full text-left`}>
        {content}
      </button>
    );
  }
  return <div className={classes}>{content}</div>;
}
