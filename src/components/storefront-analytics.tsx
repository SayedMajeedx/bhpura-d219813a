import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useStorefront } from "@/lib/storefront-context";
import {
  rememberAdClick,
  setFunnelRecording,
  setStorefrontAnalyticsConfig,
  trackStorefrontEvent,
} from "@/lib/storefront-analytics";
import { loadSnapPixel, loadTiktokPixel } from "@/lib/ad-events/pixel-scripts";
import { validTiktokPixel } from "@/lib/ad-events/tiktok-events";
import { validSnapPixel } from "@/lib/ad-events/snap-conversions";

type Choice = { decided: boolean; analytics: boolean; marketing: boolean };
const empty: Choice = { decided: false, analytics: false, marketing: false };

function savedChoice(storageKey: string): Choice {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Partial<Choice> | null;
    const decided = parsed?.decided === true;
    return {
      decided,
      analytics: decided && parsed?.analytics === true,
      marketing: decided && parsed?.marketing === true,
    };
  } catch {
    return empty;
  }
}

export function StorefrontAnalytics() {
  const { brand } = useStorefront();
  return <BrandAnalytics key={brand.id} />;
}

function BrandAnalytics() {
  const { brand, settings, lang, t } = useStorefront();
  const location = useLocation();
  const storageKey = `boutq-consent:${brand.id}`;
  const [choice, setChoice] = useState<Choice>(() => savedChoice(storageKey));
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const saved = savedChoice(storageKey);
    if (!saved.decided) setVisible(true);
  }, [storageKey]);
  const [customizing, setCustomizing] = useState(false);
  const [draft, setDraft] = useState<Choice>(empty);
  const effective = useMemo(
    () =>
      settings.analytics_consent_required
        ? choice
        : {
            decided: true,
            analytics: settings.google_analytics_enabled,
            marketing: Boolean(
              settings.meta_pixel_enabled ||
              settings.tiktok_pixel_enabled ||
              settings.snap_pixel_enabled,
            ),
          },
    [choice, settings],
  );

  useEffect(() => {
    const w = window as any;
    w.dataLayer = w.dataLayer || [];
    w.gtag =
      w.gtag ||
      function () {
        // gtag.js requires the real Arguments object here; a rest-param array
        // is treated as a data-layer event and silently breaks consent/config.
        // eslint-disable-next-line prefer-rest-params
        w.dataLayer.push(arguments);
      };
    w.gtag("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
  }, [brand.id]);

  useEffect(() => {
    const open = () => setVisible(true);
    window.addEventListener("boutq:privacy-preferences", open);
    return () => window.removeEventListener("boutq:privacy-preferences", open);
  }, []);

  useEffect(() => {
    const gaId =
      settings.google_analytics_enabled && /^G-[A-Z0-9]+$/.test(settings.google_analytics_id || "")
        ? settings.google_analytics_id
        : null;
    const metaId =
      settings.meta_pixel_enabled && /^\d{5,30}$/.test(settings.meta_pixel_id || "")
        ? settings.meta_pixel_id
        : null;
    const tiktokId =
      settings.tiktok_pixel_enabled && validTiktokPixel(settings.tiktok_pixel_id)
        ? settings.tiktok_pixel_id
        : null;
    const snapId =
      settings.snap_pixel_enabled && validSnapPixel(settings.snap_pixel_id)
        ? settings.snap_pixel_id
        : null;
    const w = window as any;

    const loadScripts = () => {
      if (gaId) {
        if (!document.getElementById("boutq-ga4")) {
          const script = document.createElement("script");
          script.id = "boutq-ga4";
          script.async = true;
          script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
          document.head.appendChild(script);
        }
        w.gtag("js", new Date());
        w.gtag("config", gaId, { send_page_view: false });
        w.gtag("consent", "update", {
          analytics_storage: effective.analytics ? "granted" : "denied",
        });
      } else {
        w.gtag("consent", "update", { analytics_storage: "denied" });
      }
      if (effective.marketing && metaId) {
        if (!w.fbq) {
          // Meta's official pixel stub: calls are forwarded or queued with the
          // original Arguments object, which fbevents.js replays verbatim.
          const fbq: any = function () {
            if (fbq.callMethod) {
              // eslint-disable-next-line prefer-spread, prefer-rest-params
              fbq.callMethod.apply(fbq, arguments);
            } else {
              // eslint-disable-next-line prefer-rest-params
              fbq.queue.push(arguments);
            }
          };
          fbq.queue = [];
          fbq.loaded = true;
          fbq.version = "2.0";
          w.fbq = fbq;
        }
        if (!document.getElementById("boutq-meta-pixel")) {
          const script = document.createElement("script");
          script.id = "boutq-meta-pixel";
          script.async = true;
          script.src = "https://connect.facebook.net/en_US/fbevents.js";
          document.head.appendChild(script);
        }
        w.fbq("init", metaId);
      }
      if (effective.marketing && tiktokId) loadTiktokPixel(tiktokId);
      if (effective.marketing && snapId) loadSnapPixel(snapId);
      setStorefrontAnalyticsConfig({
        brandId: brand.id,
        gaId,
        metaId,
        tiktokId,
        snapId,
        analyticsAllowed: Boolean(effective.analytics),
        marketingAllowed: Boolean(effective.marketing),
      });
    };

    // Defer 3rd-party analytics until user interaction or 5s fallback to protect LCP & TBT
    let loaded = false;

    const trigger = () => {
      if (loaded) return;
      loaded = true;
      cleanup();
      loadScripts();
    };

    const timer = setTimeout(trigger, 5000);

    const cleanup = () => {
      window.removeEventListener("scroll", trigger);
      window.removeEventListener("pointermove", trigger);
      window.removeEventListener("touchstart", trigger);
      window.removeEventListener("click", trigger);
      clearTimeout(timer);
    };

    window.addEventListener("scroll", trigger, { passive: true, once: true });
    window.addEventListener("pointermove", trigger, { passive: true, once: true });
    window.addEventListener("touchstart", trigger, { passive: true, once: true });
    window.addEventListener("click", trigger, { passive: true, once: true });

    return () => {
      cleanup();
      setStorefrontAnalyticsConfig(null);
    };
  }, [
    brand.id,
    effective.analytics,
    effective.marketing,
    settings.google_analytics_enabled,
    settings.google_analytics_id,
    settings.meta_pixel_enabled,
    settings.meta_pixel_id,
    settings.tiktok_pixel_enabled,
    settings.tiktok_pixel_id,
    settings.snap_pixel_enabled,
    settings.snap_pixel_id,
  ]);

  // The address the visit opened on, held in memory only: the ad's click is kept once the shopper
  // allows marketing, though they may have left the landing page before they answered.
  const [landing] = useState(() => location.searchStr);
  useEffect(() => {
    if (!effective.decided || !effective.marketing) return;
    rememberAdClick(brand.id, landing);
    if (location.searchStr !== landing) rememberAdClick(brand.id, location.searchStr);
  }, [brand.id, effective.decided, effective.marketing, landing, location.searchStr]);

  // The store's own visit count: kept unless the store asks for consent and it was not given.
  const funnelAllowed =
    !settings.analytics_consent_required || (choice.decided && choice.analytics);
  useLayoutEffect(() => {
    setFunnelRecording({ slug: brand.slug, allowed: funnelAllowed });
    return () => setFunnelRecording(null);
  }, [brand.slug, funnelAllowed]);

  useEffect(() => {
    if (effective.decided)
      trackStorefrontEvent(
        "page_view",
        { page_location: window.location.href, page_title: document.title },
        `${location.pathname}${location.searchStr}`,
      );
  }, [effective.decided, funnelAllowed, location.pathname, location.searchStr]);

  const save = (next: Choice) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Keep the choice for this page when storage is unavailable.
    }
    setChoice(next);
    setCustomizing(false);
    setVisible(false);
  };
  if (!settings.analytics_consent_required || !visible) return null;
  return (
    <Card
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="fixed inset-x-3 z-[100] mx-auto max-w-2xl px-3 py-2.5 shadow-lg"
      // Clears a bottom-fixed CTA bar (mobile purchase bar) when one is present,
      // so the banner never covers the primary action.
      style={{ bottom: "calc(0.75rem + var(--sf-sticky-cta-h, 0px))" }}
    >
      <h2 className="sr-only">{t("خيارات الخصوصية", "Privacy choices")}</h2>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {t(
          "نستخدم ملفات ضرورية لعمل المتجر، والتحليلات والتسويق بموافقتك فقط.",
          "We use essential storage. Analytics and marketing run only with your permission.",
        )}
      </p>
      {customizing && (
        <div className="my-3 grid gap-2 rounded-lg border p-3 text-sm">
          <label className="flex items-center justify-between gap-3">
            <span>{t("التحليلات", "Analytics")}</span>
            <Switch
              checked={draft.analytics}
              onCheckedChange={(v) => setDraft((c) => ({ ...c, analytics: v }))}
            />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span>{t("التسويق", "Marketing")}</span>
            <Switch
              checked={draft.marketing}
              onCheckedChange={(v) => setDraft((c) => ({ ...c, marketing: v }))}
            />
          </label>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => save({ decided: true, analytics: true, marketing: true })}>
          {t("قبول الكل", "Accept all")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => save({ decided: true, analytics: false, marketing: false })}
        >
          {t("الضروري فقط", "Essential only")}
        </Button>
        {customizing ? (
          <Button variant="secondary" size="sm" onClick={() => save({ ...draft, decided: true })}>
            {t("حفظ", "Save choices")}
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDraft(choice);
              setCustomizing(true);
            }}
          >
            {t("تخصيص", "Customize")}
          </Button>
        )}
      </div>
    </Card>
  );
}
