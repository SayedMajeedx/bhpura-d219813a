import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { PhoneInput } from "@/components/phone-input";
import { Label } from "@/components/ui/label";
import { ResponsiveImage } from "@/components/responsive-media";
import { ProductPhotoPlaceholder } from "@/components/storefront/ProductPhotoPlaceholder";
import { useStorefront } from "@/lib/storefront-context";
import { productCardRatio, PRODUCT_PHOTO_CLASS } from "@/lib/brand-templates/design-presets";
import { cn } from "@/lib/utils";
import { joinDrop } from "@/lib/collection-drops.functions";
import { phoneDigits, phoneProblem } from "@/lib/phone";
import { homeCountryOf } from "@/lib/home-country";
import { dropQueries } from "../lib/data";
import { dropCountdown, dropDate, dropTitle, type PublicDrop } from "../lib/drops";

function DropCard({ drop, standalone = false }: { drop: PublicDrop; standalone?: boolean }) {
  const { brand, settings, lang, t } = useStorefront();
  const [now, setNow] = useState(() => Date.now());
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "joined" | "error">("idle");
  const published = Boolean(drop.published_at);
  const time = dropCountdown(drop.launch_at, now);
  const Heading = standalone ? "h1" : "h2";
  useEffect(() => {
    if (published) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [published]);
  const join = async () => {
    if (!consent || !phone.startsWith("+") || phoneProblem(phone)) return setState("error");
    setState("sending");
    try {
      const result = await joinDrop({
        data: { slug: brand.slug, id: drop.id, phone: phoneDigits(phone), lang, consent: true },
      });
      setState(result.ok ? "joined" : "error");
    } catch {
      setState("error");
    }
  };
  return (
    <article
      id={`collection-drop-${drop.id}`}
      className="overflow-hidden rounded-xl border border-border bg-card scroll-mt-24"
    >
      <div className={drop.teaser_url ? "grid md:grid-cols-2" : ""}>
        {drop.teaser_url && (
          <ResponsiveImage
            src={drop.teaser_url}
            alt=""
            preset="card"
            loading="lazy"
            sizes="(min-width: 768px) 50vw, 100vw"
            className="aspect-[4/3] size-full object-cover"
          />
        )}
        <div className="flex flex-col justify-center gap-4 p-6 sm:p-8">
          <p className="flex items-center gap-2 text-sm font-medium text-primary">
            <CalendarClock className="size-4" aria-hidden />
            {published ? t("متاح الآن", "Just launched") : t("إطلاق قريب", "Coming soon")}
          </p>
          <Heading className="font-display text-3xl font-semibold break-words">
            {dropTitle(drop, lang)}
          </Heading>
          {!published && (
            <>
              <p className="text-sm text-muted-foreground">
                {t("موعد الإطلاق", "Launch date")}: {dropDate(drop.launch_at, lang)}
              </p>
              {time.due ? (
                <p role="status">
                  {t(
                    "يتم تجهيز الإطلاق الآن، يرجى الانتظار قليلاً.",
                    "The launch is being prepared. Check back shortly.",
                  )}
                </p>
              ) : (
                <>
                  <div
                    className="grid grid-cols-4 gap-2 text-center"
                    aria-label={t("الوقت المتبقي", "Time remaining")}
                  >
                    {[
                      [time.days, t("يوم", "Days")],
                      [time.hours, t("ساعة", "Hours")],
                      [time.minutes, t("دقيقة", "Minutes")],
                      [time.seconds, t("ثانية", "Seconds")],
                    ].map(([value, label]) => (
                      <div key={label} className="min-w-0 rounded-lg bg-muted p-2 sm:p-3">
                        <div className="text-xl font-semibold tabular-nums" dir="ltr">
                          {String(value).padStart(2, "0")}
                        </div>
                        <div className="text-xs text-muted-foreground">{label}</div>
                      </div>
                    ))}
                  </div>
                  {state === "joined" ? (
                    <p role="status" className="rounded-lg bg-muted p-3 text-sm">
                      {t(
                        "تم تسجيل اهتمامك. سيتمكن المتجر من إشعارك عند الإطلاق.",
                        "You're on the list. The store can contact you when the collection launches.",
                      )}
                    </p>
                  ) : (
                    <form
                      className="space-y-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void join();
                      }}
                    >
                      <Label htmlFor={`drop-phone-${drop.id}`}>
                        {t("رقم واتساب مع رمز الدولة", "WhatsApp number with country code")}
                      </Label>
                      <PhoneInput
                        id={`drop-phone-${drop.id}`}
                        home={homeCountryOf(settings)}
                        value={phone}
                        onChange={setPhone}
                        check
                        required
                      />
                      <label className="flex min-h-11 items-center gap-3 text-sm">
                        <Checkbox
                          checked={consent}
                          onCheckedChange={(v) => setConsent(v === true)}
                        />
                        {t(
                          "أوافق على تلقي إشعار بهذا الإطلاق عبر واتساب.",
                          "I agree to receive a WhatsApp notification about this launch.",
                        )}
                      </label>
                      <Button
                        type="submit"
                        size="touch"
                        disabled={!consent || state === "sending"}
                        className="w-full"
                      >
                        <Bell aria-hidden />
                        {state === "sending"
                          ? t("جاري التسجيل…", "Joining…")
                          : t("أبلغني عند الإطلاق", "Notify me at launch")}
                      </Button>
                      {state === "error" && (
                        <p role="alert" className="text-sm text-destructive">
                          {t(
                            "تعذر التسجيل. تأكد من الرقم وحاول مرة أخرى.",
                            "Could not join. Check your number and try again.",
                          )}
                        </p>
                      )}
                    </form>
                  )}
                </>
              )}
            </>
          )}
          {published && (
            <Button asChild variant="outline" size="touch" className="self-start">
              <a href={`#drop-products-${drop.id}`}>
                {t("استكشف المجموعة", "Explore the collection")}
              </a>
            </Button>
          )}
          {!standalone && (
            <Button asChild variant="outline" size="touch" className="self-start">
              <Link to="/$slug" params={{ slug: brand.slug }} search={{ drop: drop.id }}>
                {t("صفحة الإطلاق", "View launch page")}
              </Link>
            </Button>
          )}
        </div>
      </div>
      {published && (
        <div id={`drop-products-${drop.id}`} className="border-t border-border p-4 sm:p-6">
          {drop.products.length ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {drop.products.map((p) => {
                const name = (lang === "ar" ? p.name_ar : p.name_en) || p.name;
                return (
                  <Link
                    key={p.id}
                    to="/$slug/product/$id"
                    params={{ slug: brand.slug, id: p.id }}
                    className="min-w-0 space-y-2 rounded-lg focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {p.image_url ? (
                      <ResponsiveImage
                        src={p.image_url}
                        preset="card"
                        alt=""
                        loading="lazy"
                        sizes="(min-width:1024px) 25vw, 50vw"
                        className={cn(
                          PRODUCT_PHOTO_CLASS[productCardRatio(settings)],
                          "w-full rounded-lg object-cover",
                        )}
                      />
                    ) : (
                      <div
                        className={cn(
                          PRODUCT_PHOTO_CLASS[productCardRatio(settings)],
                          "overflow-hidden rounded-lg bg-muted",
                        )}
                      >
                        <ProductPhotoPlaceholder />
                      </div>
                    )}
                    <span className="block break-words text-sm font-medium">{name}</span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("لا توجد منتجات معروضة حالياً.", "No products are currently listed.")}
            </p>
          )}
        </div>
      )}
    </article>
  );
}

/** Leave the storefront untouched when there are no launches (or the feature is unavailable). */
export function CollectionDrops() {
  const { brand, t } = useStorefront();
  const { data } = useQuery(dropQueries.public(brand.slug));
  const scrolled = useRef("");
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    const key = `${brand.slug}:${hash}`;
    if (!data?.length || !hash.startsWith("collection-drop-") || scrolled.current === key) return;
    const target = document.getElementById(hash);
    if (target) {
      target.scrollIntoView?.({ block: "start" });
      scrolled.current = key;
    }
  }, [data, brand.slug]);
  if (!data?.length) return null;
  return (
    <section
      aria-label={t("إطلاقات المجموعات", "Collection drops")}
      className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6 sm:py-8"
    >
      {data.map((drop) => (
        <DropCard key={drop.id} drop={drop} />
      ))}
    </section>
  );
}

/** A shareable, focused landing view; only the requested brand's public drop can be read. */
export function CollectionDropLanding({ id }: { id: string }) {
  const { brand, t } = useStorefront();
  const query = useQuery(dropQueries.public(brand.slug, id));
  const drop = query.data?.find((d) => d.id === id);
  return (
    <section className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6 sm:py-12">
      <Button asChild variant="outline" size="touch">
        <Link to="/$slug" params={{ slug: brand.slug }} search={{}}>
          {t("العودة للمتجر", "Back to store")}
        </Link>
      </Button>
      {query.isLoading ? (
        <p role="status">{t("جاري التحميل…", "Loading…")}</p>
      ) : query.isError ? (
        <Button variant="outline" size="touch" onClick={() => void query.refetch()}>
          {t("إعادة المحاولة", "Retry")}
        </Button>
      ) : drop ? (
        <DropCard key={drop.id} drop={drop} standalone />
      ) : (
        <p role="status">{t("هذا الإطلاق غير متاح حالياً.", "This launch is not available.")}</p>
      )}
    </section>
  );
}
