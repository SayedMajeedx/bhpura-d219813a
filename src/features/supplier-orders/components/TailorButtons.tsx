import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useBrandOptional } from "@/lib/brand-context";
import type { SheetLang, SheetWhere } from "@/features/orders/lib/job-sheet";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useProfileOptional } from "@/lib/profile-context";
import { useStoreCurrency } from "@/hooks/use-store-currency";
import {
  invalidateAfterReceipt,
  receiveSupplierOrder,
  supplierOrderQueries,
} from "@/lib/data/supplier-orders";
import type { CustomerLine } from "../lib/customer-pieces";
import { supplierOrderError } from "../lib/errors";
import { SendToTailorDialog } from "./SendToTailorDialog";
import { WorkshopReadinessCheck } from "./WorkshopReadinessCheck";
import { useAdminStoreProfile } from "@/hooks/use-store-profile";
import {
  workshopReadiness,
  type WorkshopReadiness,
} from "@/features/orders/lib/workshop-readiness";
import { confirmationState, piecesToConfirm } from "@/features/orders/lib/measurement-confirm";
import { activityLogsQueries } from "@/lib/data/activity-logs";

/** Staff who may receive a customer's piece on a tailor's account: they handle orders and costs. */
function useTracksTailor() {
  const profile = useProfileOptional();
  return Boolean(profile?.hasPermission("manage_orders") && profile.canViewFinancials);
}

/**
 * Staff who send a customer's piece to the workshop: order staff. Those who cannot see costs
 * send it at no price, for finance staff to add (the owner's decision of 2026-11-03).
 */
function useSendsToWorkshop() {
  const profile = useProfileOptional();
  return Boolean(profile?.isAdmin || profile?.hasPermission("manage_orders"));
}

/**
 * "Send to workshop" on a customer's order: one step (step 2 of `docs/workshop-flow-plan.md`):
 * a supplier and their order, or the store's own workshop, then the job sheet, the supplier's
 * message and telling the customer. Staff who do not handle orders move the stage, as before.
 * Either way it checks first (`workshopReadiness`): a piece made to measure without its required
 * measurements waits, and an order with no customer or no payment is said before it goes.
 */
export function SendToTailorButton({
  brandId,
  orderId,
  lines,
  lang,
  className,
  children,
  onPlainSend,
  onSent,
  onPrintSheet,
  onTellCustomer,
  title,
  order,
}: {
  /** The send's words in this store, as its button says them. */
  title: string;
  /** Prints the order's job sheet in the language chosen, saying who has the piece. */
  onPrintSheet?: (sheetLang: SheetLang, where: SheetWhere) => void;
  onTellCustomer?: () => void;
  brandId: string;
  orderId: string;
  lines: readonly CustomerLine[];
  lang: "ar" | "en";
  className?: string;
  children: ReactNode;
  /** Moves the stage alone; `offerTell` when nothing else will offer telling the customer. */
  onPlainSend: (offerTell?: boolean) => Promise<void> | void;
  onSent: () => Promise<void> | void;
  /** The order's customer and payment, said before it goes (none from a list that lacks them). */
  order?: { hasCustomer: boolean; paid: boolean } | null;
}) {
  const sends = useSendsToWorkshop();
  const qc = useQueryClient();
  const { profile: storeProfile } = useAdminStoreProfile(brandId);
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState(false);
  const [readiness, setReadiness] = useState<WorkshopReadiness>({ blockers: [], warnings: [] });
  const go = () => (sends ? setOpen(true) : void onPlainSend(true));
  /** Whether the customer confirmed the measurements, read from the order's activity when pressed. */
  const confirmed = async (): Promise<boolean | undefined> => {
    if (!order || piecesToConfirm(lines).length === 0) return undefined;
    try {
      const logs = await qc.fetchQuery({
        ...activityLogsQueries.forOrder(brandId, orderId),
        staleTime: 15_000,
      });
      return confirmationState(logs, lines).state === "confirmed";
    } catch {
      return undefined; // unknown: said nothing rather than a warning that may be wrong
    }
  };
  const decide = (confirmedNow: boolean | undefined) => {
    const now = workshopReadiness(
      lines,
      storeProfile?.fitProfiles ?? [],
      order ? { ...order, confirmed: confirmedNow } : null,
      lang,
    );
    setReadiness(now);
    if (now.blockers.length || now.warnings.length) setAsking(true);
    else go();
  };
  // A piece that cannot be made is said at once; the customer's yes is asked only when it counts.
  const press = () => {
    const blocked = workshopReadiness(lines, storeProfile?.fitProfiles ?? [], null, lang);
    if (blocked.blockers.length || !order || piecesToConfirm(lines).length === 0) {
      decide(undefined);
      return;
    }
    void confirmed().then(decide);
  };
  return (
    <>
      <Button className={className} onClick={press}>
        {children}
      </Button>
      <WorkshopReadinessCheck
        open={asking}
        onOpenChange={setAsking}
        readiness={readiness}
        lang={lang}
        title={title}
        onContinue={go}
      />
      {sends && open && (
        <TrackedSend
          {...{
            brandId,
            orderId,
            lines,
            lang,
            onPlainSend,
            onSent,
            onPrintSheet,
            onTellCustomer,
            title,
            open,
            setOpen,
          }}
        />
      )}
    </>
  );
}

function TrackedSend({
  brandId,
  orderId,
  lines,
  lang,
  onPlainSend,
  onSent,
  onPrintSheet,
  onTellCustomer,
  title,
  open,
  setOpen,
}: Omit<Parameters<typeof SendToTailorButton>[0], "children" | "className" | "order"> & {
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const currency = useStoreCurrency(brandId);
  const navigate = useNavigate();
  const slug = useBrandOptional()?.slug;
  return (
    <>
      {open && (
        <SendToTailorDialog
          open={open}
          onOpenChange={setOpen}
          brandId={brandId}
          groups={[{ orderId, lines }]}
          currency={currency}
          lang={lang}
          onSent={() => onSent()}
          onPlainSend={onPlainSend}
          onPrintSheet={
            onPrintSheet ? (sheetLang, where) => onPrintSheet(sheetLang, where) : undefined
          }
          onTellCustomer={onTellCustomer}
          onOpenSupplierOrder={
            slug
              ? (id) =>
                  void navigate({
                    to: "/admin/b/$slug/supplier-orders/$id",
                    params: { slug, id },
                  })
              : undefined
          }
          title={title}
        />
      )}
    </>
  );
}

/**
 * "Received from workshop" on a customer's order. When its pieces are on a supplier's order,
 * they are received there (the order lines take their real cost, nothing joins the stock, and
 * the database moves the order on); otherwise it moves the stage, as before.
 */
export function ReceiveFromTailorButton({
  brandId,
  lines,
  lang,
  className,
  children,
  onPlainReceive,
  onReceived,
}: {
  brandId: string;
  lines: readonly CustomerLine[];
  lang: "ar" | "en";
  className?: string;
  children: ReactNode;
  onPlainReceive: () => Promise<void> | void;
  onReceived: () => Promise<void> | void;
}) {
  const tracks = useTracksTailor();
  if (!tracks) {
    return (
      <Button className={className} onClick={() => onPlainReceive()}>
        {children}
      </Button>
    );
  }
  return (
    <TrackedReceive
      {...{ brandId, lines, lang, className, children, onPlainReceive, onReceived }}
    />
  );
}

function TrackedReceive({
  brandId,
  lines,
  lang,
  className,
  children,
  onPlainReceive,
  onReceived,
}: Parameters<typeof ReceiveFromTailorButton>[0]) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const isAr = lang === "ar";

  const receive = async () => {
    setBusy(true);
    try {
      const ids = lines.map((l) => l.id).filter(Boolean) as string[];
      const pieces = await qc.fetchQuery(supplierOrderQueries.orderPieces(brandId, ids));
      const waiting = pieces.filter((p) => p.received_quantity < p.quantity);
      if (waiting.length === 0) return await onPlainReceive();
      const byOrder = new Map<string, Array<{ item_id: string; quantity: number }>>();
      for (const piece of waiting) {
        const list = byOrder.get(piece.po_id) ?? [];
        list.push({ item_id: piece.id, quantity: piece.quantity - piece.received_quantity });
        byOrder.set(piece.po_id, list);
      }
      for (const [poId, request] of byOrder) {
        await receiveSupplierOrder(poId, request, crypto.randomUUID());
      }
      await invalidateAfterReceipt(qc, brandId);
      await onReceived();
    } catch (error) {
      toast.error(supplierOrderError(error, isAr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button className={className} onClick={receive} disabled={busy}>
      {children}
    </Button>
  );
}
