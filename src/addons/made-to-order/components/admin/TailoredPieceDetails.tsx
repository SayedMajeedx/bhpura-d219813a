import { useId, useState } from "react";
import { Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  optionFields,
  withAnswer,
  withColourText,
  type LineField,
} from "@/addons/made-to-order/lib/tailored-piece";

type Item = {
  description?: string;
  selected_variant?: { size?: string | null; color?: string | null; fabric?: string | null } | null;
  custom_field_values?: LineField[];
};

/**
 * What the piece is cut as, chosen and not typed in the notes: its colour (one of the product's,
 * sold out or not, or another typed) and the product's own choices (a closure, a lining). The
 * colour is the line's own (`selected_variant.color`, which the job sheet, the invoice and the
 * supplier's message read) and its text follows. Order PL1114 carried no colour and wrote
 * "Dark Purple" and "full snaps" in its notes for the workshop.
 */
export function TailoredPieceDetails({
  item,
  isAr,
  colours,
  productFields,
  onChange,
}: {
  item: Item;
  isAr: boolean;
  colours: readonly string[];
  productFields: unknown;
  onChange: (patch: Partial<Item>) => void;
}) {
  const uid = useId();
  const lang = isAr ? "ar" : "en";
  const current = (item.selected_variant?.color ?? "").trim();
  const known = colours.find((c) => c.toLowerCase() === current.toLowerCase());
  const [typing, setTyping] = useState(Boolean(current) && !known);
  const options = optionFields(productFields);
  if (colours.length === 0 && options.length === 0) return null;

  const chooseColour = (colour: string) =>
    onChange({
      selected_variant: { ...(item.selected_variant ?? {}), color: colour || null },
      description: withColourText(item.description ?? "", current, colour, lang),
    });
  const answer = (key: string) =>
    (item.custom_field_values ?? []).find((f) => f.key === key)?.value ?? "";

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-3.5 shadow-2xs">
      <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
        <Palette className="h-3.5 w-3.5 text-primary" aria-hidden />
        {isAr ? "تفاصيل القطعة" : "The piece"}
      </p>

      {colours.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground" id={`${uid}-colour`}>
            {isAr ? "اللون" : "Colour"}
          </p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={`${uid}-colour`}>
            {colours.map((colour) => {
              const on = !typing && known === colour;
              return (
                <Button
                  key={colour}
                  type="button"
                  size="sm"
                  variant={on ? "default" : "outline"}
                  aria-pressed={on}
                  className="h-8"
                  onClick={() => {
                    setTyping(false);
                    chooseColour(colour);
                  }}
                >
                  {colour}
                </Button>
              );
            })}
            <Button
              type="button"
              size="sm"
              variant={typing ? "default" : "outline"}
              aria-pressed={typing}
              className="h-8"
              onClick={() => {
                setTyping(true);
                if (known) chooseColour("");
              }}
            >
              {isAr ? "لون آخر" : "Another colour"}
            </Button>
          </div>
          {typing && (
            <Input
              aria-label={isAr ? "اكتب اللون" : "Type the colour"}
              value={current}
              placeholder={isAr ? "مثال: بنفسجي غامق" : "e.g. Dark purple"}
              onChange={(e) => chooseColour(e.target.value)}
              className="h-9 text-xs"
            />
          )}
        </div>
      )}

      {options.map((field) => (
        <div key={field.key} className="space-y-1">
          <Label htmlFor={`${uid}-${field.key}`} className="text-xs font-medium">
            {isAr ? field.label_ar : field.label_en}
          </Label>
          <select
            id={`${uid}-${field.key}`}
            value={answer(field.key)}
            onChange={(e) =>
              onChange({
                custom_field_values: withAnswer(
                  item.custom_field_values ?? [],
                  field,
                  e.target.value,
                ),
              })
            }
            className="h-9 w-full max-w-full rounded-md border border-input bg-background px-3 text-xs pointer-coarse:h-11"
          >
            <option value="">{isAr ? "اختر" : "Choose"}</option>
            {field.options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      ))}
    </div>
  );
}
