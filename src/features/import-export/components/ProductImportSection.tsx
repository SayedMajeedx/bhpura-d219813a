import { useState } from "react";
import { useAdminStoreProfile } from "@/hooks/use-store-profile";
import { productImportFields } from "@/features/import-export/lib/store-columns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Upload,
  Package,
  CheckCircle2,
  FileSpreadsheet,
  Download,
  Check,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { parseCSV } from "@/lib/csv-parser";
import { importProductCatalog } from "@/lib/universal-importer";
import { downloadTemplate } from "@/features/import-export/lib/import-templates";
import { arNounOblique, countOf } from "@/lib/arabic-count";
import { useQuery } from "@tanstack/react-query";
import { businessSettingsQueries } from "@/lib/data/business-settings";
import { shouldShowPrices } from "@/lib/storefront-mode";
import { buildProductImportPayload } from "@/features/inventory/lib/product-import";

// -------------------------------------------------------------
// Component: Product Import Section
// -------------------------------------------------------------
export function ProductImportSection({
  brandId,
  isAr,
  onComplete,
}: {
  brandId: string;
  isAr: boolean;
  onComplete: () => void;
}) {
  const [selectedPreset, setSelectedPreset] = useState<
    "shopify" | "salla" | "zid" | "woocommerce" | "custom"
  >("shopify");
  const stock = useAdminStoreProfile(brandId).profile.modules.stock;
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState("");
  const [parsedRows, setParsedRows] = useState<string[][]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mappings, setMappings] = useState<Record<string, number>>({
    name: -1,
    price: -1,
    image: -1,
    stock: -1,
    sku: -1,
  });
  const [step, setStep] = useState<"upload" | "map" | "success">("upload");
  const [lastCount, setLastCount] = useState(0);
  /** Rows with no name, left out; products with no price, brought in hidden. */
  const [skippedNoName, setSkippedNoName] = useState(0);
  const [unpriced, setUnpriced] = useState(0);
  const settings = useQuery(businessSettingsQueries.detail(brandId));

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const rows = parseCSV(text);
      if (rows.length < 2) {
        toast.error(
          isAr
            ? "الملف فارغ أو لا يحتوي على صفوف بيانات صالحة"
            : "CSV file is empty or missing data rows",
        );
        return;
      }

      const fileHeaders = rows[0].map((h) => h.trim());
      setHeaders(fileHeaders);
      setParsedRows(rows.slice(1));

      // Auto-detect columns
      const newMap: Record<string, number> = { name: -1, price: -1, image: -1, stock: -1, sku: -1 };
      fileHeaders.forEach((h, idx) => {
        const lower = h.toLowerCase();
        if (
          lower.includes("name") ||
          lower.includes("title") ||
          lower.includes("اسم") ||
          lower.includes("عنوان")
        ) {
          if (newMap.name === -1) newMap.name = idx;
        } else if (lower.includes("price") || lower.includes("سعر") || lower.includes("السعر")) {
          if (newMap.price === -1) newMap.price = idx;
        } else if (lower.includes("image") || lower.includes("صورة") || lower.includes("صور")) {
          if (newMap.image === -1) newMap.image = idx;
        } else if (
          lower.includes("stock") ||
          lower.includes("qty") ||
          lower.includes("quantity") ||
          lower.includes("كمية") ||
          lower.includes("مخزون")
        ) {
          if (newMap.stock === -1) newMap.stock = idx;
        } else if (lower.includes("sku") || lower.includes("رمز")) {
          if (newMap.sku === -1) newMap.sku = idx;
        }
      });

      setMappings(newMap);
      setStep("map");
    };
    reader.readAsText(file);
  };

  const executeImport = async () => {
    if (mappings.name === -1) {
      toast.error(isAr ? "يجب ربط حقل اسم المنتج على الأقل" : "Please map product name");
      return;
    }

    setIsProcessing(true);
    setProgressMsg(isAr ? "جاري تجهيز المنتجات للترحيل..." : "Preparing products for migration...");

    try {
      const sessionId = crypto.randomUUID();
      // The inventory importer's own rules, with this page's column choices: nothing the file
      // does not say is made up (bug #51: a price and a stock of 10, a description, and a
      // "Product 3" for a row with no name).
      const {
        products: rawProducts,
        invalidCount,
        unpricedCount,
      } = buildProductImportPayload({
        rows: parsedRows,
        headers,
        preset: "custom",
        mappings,
        isAr,
        pricesMatter: shouldShowPrices(settings.data),
      });
      setSkippedNoName(invalidCount);
      setUnpriced(unpricedCount);

      const batchSize = 10;
      let inserted = 0;

      for (let i = 0; i < rawProducts.length; i += batchSize) {
        const chunk = rawProducts.slice(i, i + batchSize);
        setProgressMsg(
          isAr
            ? `جاري حفظ الدفعة (${i + 1} إلى ${Math.min(i + batchSize, rawProducts.length)})...`
            : `Inserting batch (${i + 1} - ${Math.min(i + batchSize, rawProducts.length)})...`,
        );

        const result = await importProductCatalog({
          data: {
            brandId,
            importSessionId: sessionId,
            batchIndex: Math.floor(i / batchSize),
            source: selectedPreset,
            products: chunk,
          },
        });
        inserted += result.successCount;
      }

      setLastCount(inserted);
      setStep("success");
      toast.success(
        isAr
          ? `تم استيراد ${arNounOblique(inserted, "product")} بنجاح!`
          : `Successfully imported ${countOf(inserted, "product", "en")}!`,
      );
      onComplete();
    } catch (err: any) {
      console.error(err);
      toast.error(isAr ? "فشل استيراد المنتجات" : "Product import failed");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Package className="h-5 w-5 text-primary" />
              {isAr ? "ترحيل واستيراد كتالوج المنتجات" : "Product Catalog Migration"}
            </CardTitle>
            <CardDescription>
              {isAr
                ? "ارفع ملف CSV من متجرك السابق وسيتم استيراد المنتجات، الأسعار، والمخزون مباشرة"
                : "Upload a CSV from your previous store, and its products, prices and stock come in"}
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadTemplate("products", stock)}
            className="h-8 gap-1.5 text-xs self-start sm:self-center"
          >
            <Download className="h-3.5 w-3.5" />
            {isAr ? "تحميل نموذج CSV تجريبي" : "Download Sample CSV"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {step === "upload" && (
          <div className="space-y-5">
            {/* Platform Presets */}
            <div>
              <label className="text-xs font-bold text-foreground mb-2 block">
                {isAr ? "اختر المنصة المصدر للملف:" : "Select Source Platform:"}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { id: "shopify", label: "Shopify" },
                  { id: "salla", label: isAr ? "سلة (Salla)" : "Salla" },
                  { id: "zid", label: isAr ? "زد (Zid)" : "Zid" },
                  { id: "woocommerce", label: "WooCommerce" },
                  { id: "custom", label: isAr ? "ملف مخصص" : "Custom CSV" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedPreset(item.id as any)}
                    className={`p-3 rounded-lg border text-center transition text-xs font-semibold ${
                      selectedPreset === item.id
                        ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                        : "border-border hover:border-border-strong text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Dropzone */}
            <div className="border-2 border-dashed border-border rounded-xl p-8 text-center hover:border-primary/50 transition bg-muted/20">
              <FileSpreadsheet className="h-10 w-10 mx-auto text-primary mb-3" />
              <h3 className="text-sm font-bold text-foreground mb-1">
                {isAr ? "ارفع ملف CSV للمنتجات" : "Upload Product CSV File"}
              </h3>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto mb-4">
                {isAr
                  ? "يدعم الملفات المصدرة من المنصات العالمية والعربية مع ترميز UTF-8"
                  : "Supports UTF-8 CSV exports from all regional & global platforms"}
              </p>
              <label className="inline-block">
                <span className="inline-flex items-center justify-center rounded-lg bg-primary text-primary-foreground px-4 py-2 text-xs font-bold hover:bg-primary/90 cursor-pointer shadow-sm">
                  <Upload className="h-4 w-4 me-1.5" />
                  {isAr ? "اختيار ملف CSV" : "Choose CSV File"}
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        )}

        {step === "map" && (
          <div className="space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h4 className="text-sm font-bold text-foreground">
                  {isAr ? "مطابقة الأعمدة والحقول" : "Field Mapping"}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {isAr
                    ? `تم اكتشاف ${parsedRows.length} صف من البيانات. راجع ربط الأعمدة:`
                    : `Detected ${countOf(parsedRows.length, "row", "en")}. Verify column bindings:`}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setStep("upload")}
                className="text-xs"
              >
                {isAr ? "تغيير الملف" : "Change File"}
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto p-1">
              {productImportFields(stock, isAr).map(({ field, label }) => (
                <div
                  key={field}
                  className="p-2.5 rounded-lg border border-border bg-muted/30 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-medium text-foreground">{label}</span>
                  <select
                    value={mappings[field] ?? -1}
                    onChange={(e) =>
                      setMappings((prev) => ({ ...prev, [field]: Number(e.target.value) }))
                    }
                    className="h-8 rounded-md border border-border bg-background px-2 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 max-w-[160px]"
                  >
                    <option value={-1}>{isAr ? "— تخطي الحقل —" : "— Skip —"}</option>
                    {headers.map((h, idx) => (
                      <option key={idx} value={idx}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {isProcessing && (
              <div className="space-y-2 p-3 rounded-lg bg-primary/5 border border-primary/20">
                <p className="text-xs font-semibold text-primary">{progressMsg}</p>
                <Progress value={50} className="h-1.5" />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStep("upload")}
                disabled={isProcessing}
              >
                {isAr ? "إلغاء" : "Cancel"}
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={executeImport}
                disabled={isProcessing}
                className="gap-1.5 font-bold"
              >
                {isProcessing ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                {isAr ? "بدء استيراد الكتالوج" : "Start Importing"}
              </Button>
            </div>
          </div>
        )}

        {step === "success" && (
          <div className="py-8 text-center space-y-4">
            <div className="h-14 w-14 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                {isAr ? "اكتمل استيراد المنتجات بنجاح!" : "Catalog Migration Completed!"}
              </h3>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1">
                {isAr
                  ? `تمت إضافة ${arNounOblique(lastCount, "product")} بنجاح إلى مخزونك. أصبحت جاهزة للتعديل والعرض في المتجر.`
                  : `Successfully added ${countOf(lastCount, "product", "en")} to your store inventory.`}
              </p>
              {unpriced > 0 && (
                <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-2" role="status">
                  {isAr
                    ? `دخلت مخفية لأن الملف لم يذكر سعرها: ${countOf(unpriced, "product", "ar")}. تجدها في المخزون تحت «يحتاج انتباهاً» ← «بدون سعر»، وتظهر في المتجر حين تسعّرها وتُظهرها.`
                    : `${countOf(unpriced, "product", "en")} came in hidden because the file gave no price. Find them in the inventory under Needs attention → No price, and show them once priced.`}
                </p>
              )}
              {skippedNoName > 0 && (
                <p className="text-xs text-warning max-w-sm mx-auto mt-2">
                  {isAr
                    ? `لم تُستورد صفوف بلا اسم منتج: ${skippedNoName}.`
                    : `Rows with no product name were left out: ${skippedNoName}.`}
                </p>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setParsedRows([]);
                setHeaders([]);
                setStep("upload");
              }}
              className="text-xs font-semibold"
            >
              {isAr ? "استيراد ملف إضافي" : "Import Another File"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
