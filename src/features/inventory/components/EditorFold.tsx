import * as React from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDisclosure } from "@/components/motion/use-disclosure";
import { cn } from "@/lib/utils";

/**
 * A fold of the product editor: what it holds in one line, opened on demand. The editor shows a
 * product's essentials (name, photos, price, sizes) and folds the rest, the way the settings
 * fold their advanced options (the ease-of-use review of 2026-11-28: the first tab held some
 * fifteen sections). A fold that holds a field with an error opens by itself, so a save that
 * stops never points at something hidden.
 */
export function EditorFold({
  title,
  summary,
  icon: Icon,
  attention = false,
  defaultOpen = false,
  children,
}: {
  title: string;
  /** What is inside, in a few words: "Description, fabric, care". */
  summary?: string;
  icon?: React.ElementType;
  /** A field inside needs the merchant (a save stopped on it): the fold opens. */
  attention?: boolean;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(defaultOpen || attention);
  React.useEffect(() => {
    if (attention) setOpen(true);
  }, [attention]);
  const panelId = React.useId();
  const fold = useDisclosure(open);

  return (
    <div
      className="t-acc overflow-hidden rounded-xl border border-border-strong bg-card"
      data-open={fold.shown ? "true" : "false"}
    >
      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        className="h-auto min-h-12 w-full justify-between gap-3 whitespace-normal rounded-none bg-secondary/15 px-3.5 py-3 text-start hover:bg-secondary/25"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {Icon && <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />}
          <span className="min-w-0">
            <span className="block break-words text-xs font-bold text-foreground">{title}</span>
            {summary && (
              <span className="block break-words text-xs font-normal text-muted-foreground">
                {summary}
              </span>
            )}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-quick)",
            open && "rotate-180",
          )}
        />
      </Button>
      {fold.mounted && (
        <div id={panelId} className="t-acc-panel">
          <div className="t-acc-panel-inner">
            <div className="space-y-4 border-t border-border-subtle p-4">{children}</div>
          </div>
        </div>
      )}
    </div>
  );
}
