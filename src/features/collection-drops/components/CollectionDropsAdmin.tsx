import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Rocket } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBrand } from "@/lib/brand-context";
import { useI18n } from "@/lib/i18n";
import { useProfile } from "@/lib/profile-context";
import { storeAddress } from "@/lib/platform-host";
import { invalidateCatalog, type AdminProduct } from "@/lib/data/catalog";
import { cancelDrop, dropQueries, publishDueDrop, scheduleDrop } from "../lib/data";
import { dropDate, dropStatus, dropTitle, type AdminDrop } from "../lib/drops";

function Waitlist({
  drop,
  slug,
  brandId,
  lang,
}: {
  drop: AdminDrop;
  slug: string;
  brandId: string;
  lang: "ar" | "en";
}) {
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const contacts = useQuery({ ...dropQueries.contacts(brandId, drop.id, page), enabled: open });
  const count = drop.waitlist_count;
  const title = dropTitle(drop, lang);
  return (
    <details
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="space-y-3 rounded-md border border-border p-3"
    >
      <summary className="cursor-pointer text-sm font-medium">
        {lang === "ar" ? "قائمة الانتظار" : "Waitlist"} · {count}
      </summary>
      <p className="text-xs text-muted-foreground">
        {lang === "ar"
          ? "الأرقام التي وافقت على إشعار هذا الإطلاق فقط. افتح واتساب وأرسل الإشعار بنفسك بعد الإطلاق."
          : "Contacts opted in to this launch only. Open WhatsApp and send the notice yourself after publication."}
      </p>
      {contacts.isLoading && (
        <p role="status" className="text-sm">
          {lang === "ar" ? "جاري التحميل…" : "Loading…"}
        </p>
      )}
      {contacts.isError && (
        <Button variant="outline" size="sm" onClick={() => void contacts.refetch()}>
          {lang === "ar" ? "إعادة المحاولة" : "Retry contacts"}
        </Button>
      )}
      {contacts.data?.map((c) => {
        const message =
          c.lang === "ar"
            ? `تم إطلاق ${drop.title_ar}! اكتشف المجموعة: ${storeAddress(slug)}?drop=${drop.id}`
            : `${drop.title_en} has launched! Explore the collection: ${storeAddress(slug)}?drop=${drop.id}`;
        return (
          <div
            key={c.phone}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2"
          >
            <span dir="ltr" className="text-sm tabular-nums">
              +{c.phone}
            </span>
            {drop.published_at && (
              <Button asChild variant="outline" size="sm">
                <a
                  href={`https://wa.me/${c.phone}?text=${encodeURIComponent(message)}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${lang === "ar" ? "إشعار" : "Notify"} ${c.phone}`}
                >
                  WhatsApp
                </a>
              </Button>
            )}
          </div>
        );
      })}
      {count > 25 && (
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
          >
            {lang === "ar" ? "السابق" : "Previous"}
          </Button>
          <span className="text-xs">
            {page + 1} / {Math.ceil(count / 25)}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={(page + 1) * 25 >= count}
            onClick={() => setPage((p) => p + 1)}
          >
            {lang === "ar" ? "التالي" : "Next"}
          </Button>
        </div>
      )}
      <span className="sr-only">{title}</span>
    </details>
  );
}

export function CollectionDropsAdmin({ products }: { products: AdminProduct[] }) {
  const brand = useBrand();
  const { lang } = useI18n();
  const language = lang === "ar" ? "ar" : "en";
  const t = (ar: string, en: string) => (language === "ar" ? ar : en);
  const { hasPermission } = useProfile();
  const qc = useQueryClient();
  const q = useQuery(dropQueries.admin(brand.id));
  const [titleAr, setAr] = useState("");
  const [titleEn, setEn] = useState("");
  const [launch, setLaunch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [teaser, setTeaser] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [cancel, setCancel] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const reserved = new Set(
    (q.data ?? []).filter((d) => dropStatus(d) === "scheduled").flatMap((d) => d.product_ids),
  );
  const eligible = products.filter(
    (p) =>
      p.is_active === false &&
      !p.archived_at &&
      p.item_kind !== "service" &&
      !p.is_package &&
      !reserved.has(p.id),
  );
  const name = (p: AdminProduct) => (language === "ar" ? p.name_ar : p.name_en) || p.name;
  const refresh = async () => {
    await Promise.all([
      q.refetch(),
      invalidateCatalog(qc, brand.id),
      qc.invalidateQueries({ queryKey: ["storefront", brand.slug] }),
    ]);
  };
  const save = async () => {
    if (
      !titleAr.trim() ||
      !titleEn.trim() ||
      !launch ||
      !selected.length ||
      Date.parse(launch) <= Date.now()
    ) {
      setError(true);
      return;
    }
    setSaving(true);
    setError(false);
    try {
      await scheduleDrop(brand.id, {
        titleAr,
        titleEn,
        launchAt: new Date(launch).toISOString(),
        ids: selected,
        teaser,
      });
      setSelected([]);
      setTeaser(null);
      setAr("");
      setEn("");
      setLaunch("");
      setShowForm(false);
      await refresh();
      toast.success(t("تمت جدولة الإطلاق", "Launch scheduled"));
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };
  const cancelScheduled = async (id: string) => {
    setSaving(true);
    try {
      await cancelDrop(brand.id, id);
      setCancel(null);
      await refresh();
      toast.success(t("تم إلغاء الإطلاق", "Launch cancelled"));
    } catch {
      toast.error(t("تعذر إلغاء الإطلاق", "Couldn't cancel launch"));
    } finally {
      setSaving(false);
    }
  };
  const publishDue = async (id: string) => {
    setSaving(true);
    try {
      const published = await publishDueDrop(brand.id, id);
      await refresh();
      if (published) toast.success(t("تم نشر المجموعة", "Collection published"));
      else toast.info(t("تحقق من موعد الإطلاق وحالته", "Check the launch time and status"));
    } catch {
      toast.error(t("تعذر نشر المجموعة", "Could not publish collection"));
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <Rocket className="size-5 text-primary" aria-hidden />
            {t("إطلاقات المجموعات", "Collection drops")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t(
              "جدول نشر المنتجات المخفية واجمع اهتمام العملاء قبل الإطلاق.",
              "Schedule hidden products to go live and collect interest before launch.",
            )}
          </p>
        </div>
        <Button
          onClick={() => setShowForm((v) => !v)}
          variant={showForm ? "outline" : "default"}
          disabled={q.isError || q.isLoading}
        >
          {showForm ? t("إغلاق", "Close") : t("إطلاق جديد", "New drop")}
        </Button>
      </header>
      {q.isError && (
        <div role="alert" className="rounded-md border border-border p-4 text-sm">
          {t("تعذر تحميل الإطلاقات.", "Could not load collection drops.")}{" "}
          <Button variant="outline" size="sm" onClick={() => void q.refetch()}>
            {t("إعادة المحاولة", "Retry")}
          </Button>
        </div>
      )}
      {showForm && (
        <form
          className="space-y-4 rounded-md border border-border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="drop-title-ar">
                {t("اسم المجموعة بالعربية", "Arabic collection name")}
              </Label>
              <Input
                id="drop-title-ar"
                dir="rtl"
                value={titleAr}
                onChange={(e) => setAr(e.target.value)}
                maxLength={120}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="drop-title-en">
                {t("اسم المجموعة بالإنجليزية", "English collection name")}
              </Label>
              <Input
                id="drop-title-en"
                dir="ltr"
                value={titleEn}
                onChange={(e) => setEn(e.target.value)}
                maxLength={120}
                required
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="drop-launch">
              {t("موعد الإطلاق (توقيت جهازك)", "Launch time (your device time)")}
            </Label>
            <Input
              type="datetime-local"
              id="drop-launch"
              dir="ltr"
              value={launch}
              onChange={(e) => setLaunch(e.target.value)}
              required
              className="max-w-sm"
            />
            <p className="text-xs text-muted-foreground">
              {Intl.DateTimeFormat().resolvedOptions().timeZone}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="drop-product-search">
              {t("اختر المنتجات المخفية", "Choose hidden products")} · {selected.length}/50
            </Label>
            <Input
              id="drop-product-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("ابحث بالاسم", "Search by name")}
            />
            <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-border p-2">
              {eligible
                .filter((p) => name(p).toLowerCase().includes(search.toLowerCase()))
                .map((p) => (
                  <label key={p.id} className="flex min-h-11 items-center gap-2 text-sm">
                    <Checkbox
                      checked={selected.includes(p.id)}
                      disabled={selected.length >= 50 && !selected.includes(p.id)}
                      onCheckedChange={(v) => {
                        setSelected((ids) =>
                          v === true ? [...ids, p.id] : ids.filter((id) => id !== p.id),
                        );
                        if (v !== true && teaser === p.id) setTeaser(null);
                      }}
                    />
                    {p.image_url && (
                      <img src={p.image_url} alt="" className="size-10 rounded object-cover" />
                    )}
                    <span className="break-words">{name(p)}</span>
                  </label>
                ))}
              {!eligible.length && (
                <p className="p-3 text-sm text-muted-foreground">
                  {t(
                    "أخفِ المنتجات من المتجر أولاً لتتمكن من جدولتها.",
                    "Hide products from the storefront before scheduling them.",
                  )}
                </p>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="drop-teaser">
              {t("صورة تشويقية (اختياري)", "Teaser image (optional)")}
            </Label>
            <select
              id="drop-teaser"
              value={teaser ?? ""}
              onChange={(e) => setTeaser(e.target.value || null)}
              className="min-h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            >
              <option value="">
                {t("بدون صورة — تبقى المنتجات سرية", "No image — keep products secret")}
              </option>
              {eligible
                .filter((p) => selected.includes(p.id) && p.image_url)
                .map((p) => (
                  <option value={p.id} key={p.id}>
                    {name(p)}
                  </option>
                ))}
            </select>
          </div>
          <p className="text-sm text-muted-foreground">
            {t(
              "ستبقى المنتجات مخفية حتى موعد الإطلاق. يمكن إلغاء الجدولة قبل النشر؛ لن تُنشر المنتجات عند الإلغاء.",
              "Products stay hidden until launch. Cancelling before publication keeps them hidden.",
            )}
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {t(
                "تعذر الجدولة. تحقق من الأسماء والموعد المستقبلي والمنتجات المخفية غير المجدولة.",
                "Could not schedule. Check both names, a future date, and hidden products not already scheduled.",
              )}
            </p>
          )}
          <Button type="submit" disabled={saving || !selected.length}>
            <CalendarClock aria-hidden />
            {saving ? t("جاري الحفظ…", "Saving…") : t("جدولة الإطلاق", "Schedule launch")}
          </Button>
        </form>
      )}
      {q.isLoading && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("جاري التحميل…", "Loading…")}
        </p>
      )}
      {q.isSuccess && !q.data.length && !showForm && (
        <div className="rounded-md border border-border p-8 text-center">
          <Rocket className="mx-auto mb-3 size-7 text-muted-foreground" />
          <p className="font-medium">{t("لا توجد إطلاقات بعد", "No drops yet")}</p>
        </div>
      )}
      {q.data?.map((d) => {
        const status = dropStatus(d);
        return (
          <article key={d.id} className="space-y-3 rounded-md border border-border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold break-words">{dropTitle(d, language)}</h2>
                <p className="text-sm text-muted-foreground">{dropDate(d.launch_at, language)}</p>
              </div>
              <span className="rounded-md bg-muted px-3 py-1 text-xs font-medium">
                {status === "published"
                  ? t("تم الإطلاق", "Published")
                  : status === "cancelled"
                    ? t("ملغى", "Cancelled")
                    : t("مجدول", "Scheduled")}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div className="rounded-md bg-muted p-3">
                <div className="text-lg font-semibold tabular-nums">{d.product_ids.length}</div>
                {t("المنتجات", "Products")}
              </div>
              <div className="rounded-md bg-muted p-3">
                <div className="text-lg font-semibold tabular-nums">{d.waitlist_count}</div>
                {t("المهتمون", "Waitlist")}
              </div>
              <div className="rounded-md bg-muted p-3">
                <div className="text-lg font-semibold tabular-nums">{d.orders_count}</div>
                {t("طلبات المنتجات بعد الإطلاق", "Orders with drop items")}
              </div>
            </div>
            {status === "scheduled" &&
              (cancel === d.id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm">
                    {t(
                      "إلغاء الجدولة مع إبقاء المنتجات مخفية؟",
                      "Cancel and keep the products hidden?",
                    )}
                  </p>
                  <Button
                    variant="destructive"
                    disabled={saving}
                    onClick={() => void cancelScheduled(d.id)}
                  >
                    {t("تأكيد الإلغاء", "Confirm cancellation")}
                  </Button>
                  <Button variant="outline" onClick={() => setCancel(null)}>
                    {t("تراجع", "Keep drop")}
                  </Button>
                </div>
              ) : (
                <Button variant="outline" onClick={() => setCancel(d.id)}>
                  {t("إلغاء الإطلاق", "Cancel launch")}
                </Button>
              ))}
            {status === "scheduled" && Date.parse(d.launch_at) <= Date.now() && (
              <Button disabled={saving} onClick={() => void publishDue(d.id)}>
                {t("نشر الإطلاق المستحق", "Publish due drop")}
              </Button>
            )}
            {status !== "cancelled" && (
              <Button asChild variant="outline">
                <a
                  href={`${storeAddress(brand.slug)}?drop=${d.id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("عرض في المتجر", "View in store")}
                </a>
              </Button>
            )}
            {hasPermission("manage_customers") && d.waitlist_count > 0 && (
              <Waitlist drop={d} slug={brand.slug} brandId={brand.id} lang={language} />
            )}
          </article>
        );
      })}
    </section>
  );
}
