import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppDialogBody } from "@/components/ui/app-dialog";
import {
  invalidateBusinessSettings,
  saveBusinessSettings,
  type BusinessSettingsPatch,
} from "@/lib/data/business-settings";
import { uploadPublicMedia } from "@/lib/r2-upload";
import { derivePalette, extractLogoPalette, normalizeHex } from "@/lib/logo-palette";
import { paletteToSettingsPatch } from "@/lib/brand-palette-apply";
import { friendlyError } from "@/lib/friendly-error";
import { SetupFooter } from "./SetupFooter";

/** A few colours to start from when the logo gives none worth taking. */
const STARTERS = ["#1c1917", "#7a4a3a", "#8c6d58", "#2f4a3a", "#1f3a5f", "#6b2f4a"];

/**
 * Screen one: the store's logo and its colour. The logo is uploaded as Settings uploads it, and
 * its colours are offered (`extractLogoPalette`); the colour chosen sets the store's whole
 * palette as Settings' palette does (`paletteToSettingsPatch`), so the storefront wears it at once.
 */
export function LookStep({
  brandId,
  lang,
  logoUrl,
  accent,
  onDone,
  onSkip,
}: {
  brandId: string;
  lang: "ar" | "en";
  logoUrl: string | null;
  accent: string | null;
  onDone: () => void;
  onSkip: () => void;
}) {
  const ar = lang === "ar";
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [logo, setLogo] = useState<string | null>(logoUrl);
  const [swatches, setSwatches] = useState<string[]>([]);
  const [colour, setColour] = useState<string>(accent || STARTERS[0]);
  const [fromLogo, setFromLogo] = useState(false);
  // A colour picked here (or offered by a new logo) rewrites the palette; untouched, a store's
  // own header, footer and button colours stay as it set them.
  const [colourPicked, setColourPicked] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickFile = async (file: File) => {
    setError(null);
    setUploading(true);
    try {
      const [url, palette] = await Promise.all([
        uploadPublicMedia(brandId, file, "logo"),
        extractLogoPalette(file),
      ]);
      setLogo(url);
      const offered = [palette.primary, palette.accent, ...palette.swatches]
        .filter(Boolean)
        .map((hex) => normalizeHex(hex));
      setSwatches([...new Set(offered)].slice(0, 6));
      setColour(normalizeHex(palette.accent || palette.primary));
      setFromLogo(true);
      setColourPicked(true);
    } catch (e) {
      setError(
        friendlyError(e, { lang, fallback: ar ? "تعذر رفع الشعار" : "Could not upload the logo" }),
      );
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    const writesColour = colourPicked || !accent;
    if (!writesColour && logo === logoUrl) {
      onDone();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const patch = {
        ...(logo && logo !== logoUrl ? { logo_url: logo } : {}),
        // The colour picked is the colour saved: the derived palette fills in the rest.
        ...(writesColour
          ? paletteToSettingsPatch(
              { ...derivePalette(colour), primary: colour, accent: colour },
              fromLogo ? "logo" : "manual",
            )
          : {}),
      } as BusinessSettingsPatch;
      await saveBusinessSettings(brandId, patch);
      await invalidateBusinessSettings(qc, brandId);
      onDone();
    } catch (e) {
      setError(friendlyError(e, { lang, fallback: ar ? "تعذر الحفظ" : "Could not save" }));
    } finally {
      setSaving(false);
    }
  };

  const choices = [...new Set([...swatches, ...STARTERS])].slice(0, 8);

  return (
    <>
      <AppDialogBody>
        <div className="space-y-2">
          <p className="text-sm font-semibold">{ar ? "شعار المتجر" : "Your logo"}</p>
          <div className="flex flex-wrap items-center gap-4">
            <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-muted/30">
              {logo ? (
                <img src={logo} alt="" className="h-full w-full object-contain p-1.5" />
              ) : (
                <ImagePlus className="h-6 w-6 text-muted-foreground" aria-hidden />
              )}
            </div>
            <div className="space-y-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => input.current?.click()}
                disabled={uploading}
              >
                {uploading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {logo ? (ar ? "تغيير الشعار" : "Change logo") : ar ? "ارفع الشعار" : "Upload logo"}
              </Button>
              <p className="text-xs text-muted-foreground">
                {ar
                  ? "PNG بخلفية شفافة أفضل. نقترح ألوانك منه."
                  : "A PNG with a clear background works best. We suggest your colours from it."}
              </p>
            </div>
            <input
              ref={input}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label={ar ? "ملف الشعار" : "Logo file"}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void pickFile(file);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-semibold">{ar ? "لون متجرك" : "Your store's colour"}</p>
          <p className="text-xs text-muted-foreground">
            {ar
              ? "يظهر على الأزرار والعناوين. تقدر تغيّر كل لون لاحقاً من الإعدادات."
              : "It goes on buttons and headings. Every colour can be changed later in Settings."}
          </p>
          <div
            className="flex flex-wrap items-center gap-2"
            role="radiogroup"
            aria-label={ar ? "اللون" : "Colour"}
          >
            {choices.map((hex) => (
              <button
                key={hex}
                type="button"
                role="radio"
                aria-checked={colour === hex}
                aria-label={hex}
                onClick={() => {
                  setColour(hex);
                  setColourPicked(true);
                }}
                className={`h-10 w-10 rounded-full border-2 transition-transform ${colour === hex ? "scale-110 border-foreground" : "border-transparent"}`}
                style={{ backgroundColor: hex }}
              />
            ))}
            <label className="flex h-10 items-center gap-2 rounded-full border border-border px-3 text-xs font-medium">
              <input
                type="color"
                value={colour}
                onChange={(e) => {
                  setColour(e.target.value);
                  setFromLogo(false);
                  setColourPicked(true);
                }}
                className="h-6 w-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
                aria-label={ar ? "لون آخر" : "Another colour"}
              />
              {ar ? "لون آخر" : "Another"}
            </label>
          </div>
        </div>
      </AppDialogBody>
      <SetupFooter
        lang={lang}
        onSkip={onSkip}
        primary={ar ? "احفظ وتابع" : "Save and continue"}
        onPrimary={() => void save()}
        busy={saving}
        disabled={uploading}
        error={error}
      />
    </>
  );
}
