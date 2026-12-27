import { useState } from "react";
import { Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CampaignLinkDialog } from "@/components/admin/CampaignLinkDialog";
import type { ContentStudio } from "@/features/content-studio/hooks/use-content-studio";
import { studioCampaignTarget } from "@/features/content-studio/lib/studio-campaign";

/** Generate a campaign-tagged link from the actual creative, using the shared dashboard tool. */
export function StudioCampaignLink({ studio }: { studio: ContentStudio }) {
  const { isAr, templateId, selected, deckPieces } = studio;
  const [open, setOpen] = useState(false);
  const target = studioCampaignTarget({
    templateId,
    selected,
    deckPieces,
    lang: isAr ? "ar" : "en",
  });
  const labels = {
    product: isAr ? "صفحة المنتج" : "Product page",
    sale: isAr ? "صفحة التخفيضات" : "Sale collection",
    catalog: isAr ? "كل المنتجات" : "All products",
    home: isAr ? "الصفحة الرئيسية" : "Store home",
  };
  return (
    <div className="space-y-1.5 rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold">{isAr ? "رابط الحملة" : "Campaign link"}</p>
          <p className="break-words text-xs text-muted-foreground">
            {labels[target.kind]}
            {target.name ? ` · ${target.name}` : ""}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11 gap-1.5"
          onClick={() => setOpen(true)}
        >
          <Link2 className="size-4" aria-hidden="true" />
          {isAr ? "إنشاء رابط تتبّع" : "Create tracked link"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {isAr
          ? "استخدم الرابط في البايو أو الستوري لتمييز زيارات هذا المنشور."
          : "Use this link in your bio or story to distinguish visits from this post."}
      </p>
      {open && (
        <CampaignLinkDialog
          key={`${studio.brand.id}:${target.path}`}
          open
          onOpenChange={setOpen}
          path={target.path}
          pageName={target.name || labels[target.kind]}
          isAr={isAr}
          pageLang={isAr ? "ar" : "en"}
          requireCampaign
        />
      )}
    </div>
  );
}
