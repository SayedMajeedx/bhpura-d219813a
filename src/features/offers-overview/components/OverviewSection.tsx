import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { OverviewLine } from "@/features/offers-overview/lib/overview";

/** The pages a section links to, by address (each one the owner may open: `manage_settings`). */
export type OverviewPage =
  | "/admin/b/$slug/discounts"
  | "/admin/b/$slug/loyalty"
  | "/admin/b/$slug/gift-cards"
  | "/admin/b/$slug/reviews"
  | "/admin/b/$slug/bookings";

/**
 * One card of "Offers & rewards": its title with whether it is on, its lines (each a sentence and
 * a quieter detail), what it says when it holds nothing, and a link to the page it is set on.
 */
export function OverviewSection({
  id,
  icon: Icon,
  title,
  state,
  lines,
  empty,
  footnote,
  link,
  slug,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  /** "On" / "Off" beside the title; none for a section that is only a sentence. */
  state?: { on: boolean; label: string } | null;
  lines: readonly OverviewLine[];
  /** Said when there are no lines. */
  empty?: string | null;
  /** A muted line under the list (a count of what is not listed, a rule). */
  footnote?: ReactNode;
  link: { to: OverviewPage; label: string };
  slug: string;
  children?: ReactNode;
}) {
  const headingId = `offers-overview-${id}`;
  return (
    <Card
      aria-labelledby={headingId}
      role="region"
      data-section={id}
      className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5"
    >
      <div className="flex min-w-0 items-center justify-between gap-3">
        <h2
          id={headingId}
          className="flex min-w-0 items-center gap-2 font-heading text-base font-bold text-foreground"
        >
          <Icon className="h-4.5 w-4.5 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 break-words">{title}</span>
        </h2>
        {state && (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-semibold",
              state.on ? "bg-success/15 text-success" : "bg-muted text-muted-foreground",
            )}
          >
            {state.label}
          </span>
        )}
      </div>

      {lines.length > 0 ? (
        <ul className="space-y-2">
          {lines.map((line, index) => (
            <li
              key={`${line.text}-${index}`}
              className="min-w-0 rounded-xl border border-border-subtle bg-muted/30 px-3 py-2"
            >
              <p className="break-words text-sm text-foreground">{line.text}</p>
              {line.detail && (
                <p className="break-words text-xs text-muted-foreground">{line.detail}</p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        empty && <p className="text-sm text-muted-foreground">{empty}</p>
      )}

      {children}
      {footnote && <p className="text-xs text-muted-foreground">{footnote}</p>}

      <Link
        to={link.to}
        params={{ slug }}
        className="mt-auto self-start text-xs font-semibold text-primary hover:underline"
      >
        {link.label}
      </Link>
    </Card>
  );
}
