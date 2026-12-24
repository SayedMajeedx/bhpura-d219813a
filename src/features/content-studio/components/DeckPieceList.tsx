import { useState } from "react";
import { ArrowDown, ArrowUp, ImageOff, Images, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { captionAmount } from "@/features/content-studio/lib/studio-caption";
import type { DeckPieceInfo } from "@/features/content-studio/lib/offer-carousel";
import type { ContentStudio } from "@/features/content-studio/hooks/use-content-studio";

/**
 * The carousel's pieces in their order: each with its prices now, moved up or down, taken out, or
 * given another of its photos.
 */
export function DeckPieceList({ studio }: { studio: ContentStudio }) {
  const { isAr, deckPieces } = studio;
  const [photosOf, setPhotosOf] = useState<string | null>(null);
  return (
    <ol className="max-h-96 space-y-1.5 overflow-y-auto p-0.5">
      {deckPieces.map((piece, index) => (
        <DeckPieceRow
          key={piece.id}
          studio={studio}
          piece={piece}
          index={index}
          last={index === deckPieces.length - 1}
          open={photosOf === piece.id}
          onPhotos={() => setPhotosOf((now) => (now === piece.id ? null : piece.id))}
          isAr={isAr}
        />
      ))}
    </ol>
  );
}

function DeckPieceRow({
  studio,
  piece,
  index,
  last,
  open,
  onPhotos,
  isAr,
}: {
  studio: ContentStudio;
  piece: DeckPieceInfo;
  index: number;
  last: boolean;
  open: boolean;
  onPhotos: () => void;
  isAr: boolean;
}) {
  const { currencySymbol, moveDeckPiece, toggleDeckPiece, deckPieces, deck, changeDeck } = studio;
  const action = (label: string) => (isAr ? `${label}: ${piece.label}` : `${label} ${piece.label}`);
  return (
    <li className="rounded-xl border border-border bg-card/60 p-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-5 shrink-0 text-center text-xs font-bold tabular-nums text-muted-foreground">
          {index + 1}
        </span>
        {piece.imageUrl ? (
          <img
            src={piece.imageUrl}
            alt=""
            loading="lazy"
            className="h-12 w-9 shrink-0 rounded-md object-cover"
          />
        ) : (
          <span className="grid h-12 w-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
            <ImageOff className="size-3.5" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1 basis-28">
          <p dir="auto" className="line-clamp-2 break-words text-page-start text-xs font-semibold">
            {piece.label}
          </p>
          {piece.now ? (
            <p className="flex flex-wrap items-baseline gap-x-1.5 text-xs tabular-nums text-muted-foreground">
              <span className="font-semibold text-foreground">
                {captionAmount(piece.now)} {currencySymbol}
              </span>
              {piece.was ? <s>{captionAmount(piece.was)}</s> : null}
            </p>
          ) : null}
        </div>
        <div className="ms-auto flex items-center">
          {piece.photos.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-expanded={open}
              aria-label={action(isAr ? "تغيير الصورة" : "Change the photo of")}
              onClick={onPhotos}
              className="size-8"
            >
              <Images className="size-4" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={index === 0}
            aria-label={action(isAr ? "تقديم" : "Move earlier:")}
            onClick={() => moveDeckPiece(piece.id, -1)}
            className="size-8"
          >
            <ArrowUp className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={last}
            aria-label={action(isAr ? "تأخير" : "Move later:")}
            onClick={() => moveDeckPiece(piece.id, 1)}
            className="size-8"
          >
            <ArrowDown className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={deckPieces.length === 1}
            aria-label={action(isAr ? "إزالة" : "Take out")}
            onClick={() => toggleDeckPiece(piece.id)}
            className="size-8"
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>
      {open && (
        <div
          role="group"
          aria-label={action(isAr ? "صور" : "Photos of")}
          className="mt-1.5 flex snap-x gap-1.5 overflow-x-auto pb-1"
        >
          {piece.photos.map((url, place) => (
            <button
              key={url}
              type="button"
              aria-pressed={url === piece.imageUrl}
              aria-label={isAr ? `الصورة ${place + 1}` : `Photo ${place + 1}`}
              onClick={() => changeDeck({ photos: { ...deck.photos, [piece.id]: url } })}
              className={cn(
                "shrink-0 cursor-pointer snap-start overflow-hidden rounded-lg border-2 focus-visible:outline-2 focus-visible:outline-ring",
                url === piece.imageUrl ? "border-primary" : "border-transparent",
              )}
            >
              <img src={url} alt="" loading="lazy" className="h-20 w-15 object-cover" />
            </button>
          ))}
        </div>
      )}
    </li>
  );
}
