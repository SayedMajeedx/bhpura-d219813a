import { useId, useState } from "react";
import { Hash } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { codePrefix, numberedCodeExample } from "@/features/incubators/lib/forms";
import type { Incubator } from "@/features/incubators/types";

/**
 * How this partner codes the pieces it holds (migration 20270101100000): the codes it is given,
 * or its own numbering, a prefix with the model's number and the size (RA Boutique's PL001-56).
 * Our own code stays on each size; this is only the partner's. Setting a prefix recodes every
 * piece the partner holds, by the models' names, so the form says so.
 */
export function PartnerCodeFields({ isAr, editing }: { isAr: boolean; editing: Incubator | null }) {
  const id = useId();
  const [prefix, setPrefix] = useState(editing?.code_prefix ?? "");
  const shown = codePrefix(prefix);
  const changes = Boolean(editing) && shown !== (editing?.code_prefix ?? null);
  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border border-border p-3">
      <legend className="flex items-center gap-1.5 px-1 text-sm font-semibold">
        <Hash className="h-3.5 w-3.5" aria-hidden />
        {isAr ? "كود القطع عند الشريك" : "Piece codes at this partner"}
      </legend>
      <p className="text-xs leading-5 text-muted-foreground">
        {isAr
          ? "اتركه فارغًا ليبقى كود الشريك كما تكتبه. إذا كتبت بداية، يرقّم النظام كل قطعة عنده: البداية، ثم رقم الموديل (3 أرقام، لكل منتج بكل لون رقمه)، ثم شَرطة والمقاس (رقمين). كودنا يبقى كما هو."
          : "Leave it empty to keep the partner's code as you type it. With a prefix, every piece there is numbered: the prefix, the model's number (3 digits, one per product in each colour), then a dash and the size (2 digits). Our own code stays as it is."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <Label htmlFor={`${id}-prefix`}>{isAr ? "بداية الكود" : "Code prefix"}</Label>
          <Input
            id={`${id}-prefix`}
            name="code_prefix"
            value={prefix}
            onChange={(event) => setPrefix(event.target.value)}
            maxLength={6}
            dir="ltr"
            autoComplete="off"
            placeholder="PL"
            className="mt-2 uppercase"
          />
        </div>
        <div className="min-w-0">
          <Label htmlFor={`${id}-category`}>
            {isAr ? "الفئة في ملف الشريك" : "Category in their sheet"}
          </Label>
          <Input
            id={`${id}-category`}
            name="sheet_category"
            defaultValue={editing?.sheet_category ?? ""}
            maxLength={60}
            dir="auto"
            autoComplete="off"
            placeholder={isAr ? "اسم المتجر" : "The store's name"}
            className="mt-2"
          />
        </div>
      </div>
      {shown && (
        <p className="text-xs text-muted-foreground">
          {isAr ? "مثال: " : "For example: "}
          <bdi className="font-mono font-semibold text-foreground">
            {numberedCodeExample(shown, 1, "56")}
          </bdi>
          {isAr ? " = الموديل 001، مقاس 56" : " = model 001, size 56"}
        </p>
      )}
      {changes && shown && (
        <p className="rounded-lg bg-warning/10 p-2 text-xs text-foreground">
          {isAr
            ? "عند الحفظ تتغيّر أكواد كل القطع الموجودة عند هذا الشريك إلى الترقيم الجديد، مرتّبة حسب اسم المنتج. ملفات التحويل السابقة تبقى بأكوادها القديمة."
            : "On saving, every piece this partner holds is recoded in the new numbering, in order of the products' names. Earlier transfer sheets keep their old codes."}
        </p>
      )}
    </fieldset>
  );
}

/** Under a send or a move: the partner numbers its own codes, so none is typed here. */
export function NumberedCodesNote({
  isAr,
  partner,
}: {
  isAr: boolean;
  partner: Pick<Incubator, "code_prefix"> | null | undefined;
}) {
  if (!partner?.code_prefix) return null;
  return (
    <p className="mt-1.5 text-xs text-muted-foreground">
      {isAr ? "أكواد هذا الشريك يرقّمها النظام: " : "This partner's codes are numbered for you: "}
      <bdi className="font-mono">{numberedCodeExample(partner.code_prefix, 1, "56")}</bdi>
    </p>
  );
}
