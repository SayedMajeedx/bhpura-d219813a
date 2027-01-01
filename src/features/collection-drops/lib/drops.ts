export type DropProduct = {
  id: string;
  name: string;
  name_ar: string | null;
  name_en: string | null;
  image_url: string | null;
};

export type PublicDrop = {
  id: string;
  title_ar: string;
  title_en: string;
  teaser_url: string | null;
  launch_at: string;
  published_at: string | null;
  products: DropProduct[];
};

export type AdminDrop = Omit<PublicDrop, "products"> & {
  product_ids: string[];
  cancelled_at: string | null;
  waitlist_count: number;
  orders_count: number;
};
export type DropContact = { phone: string; lang: "ar" | "en"; joined_at: string };

export function dropCountdown(launchAt: string, now: number) {
  const seconds = Math.max(0, Math.ceil((Date.parse(launchAt) - now) / 1000));
  return {
    days: Math.floor(seconds / 86400),
    hours: Math.floor((seconds % 86400) / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    seconds: seconds % 60,
    due: seconds === 0,
  };
}

export function dropDate(date: string, lang: "ar" | "en") {
  return new Date(date).toLocaleString(lang === "ar" ? "ar-BH-u-nu-latn" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function dropTitle(drop: Pick<PublicDrop, "title_ar" | "title_en">, lang: "ar" | "en") {
  return lang === "ar" ? drop.title_ar : drop.title_en;
}

export function dropStatus(drop: AdminDrop) {
  return drop.cancelled_at ? "cancelled" : drop.published_at ? "published" : "scheduled";
}
