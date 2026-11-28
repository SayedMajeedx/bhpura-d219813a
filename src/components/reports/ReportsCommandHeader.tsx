import { BarChart3 } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";

interface ReportsCommandHeaderProps {
  lang: "ar" | "en";
  title?: string;
  subtitle?: string;
}

/** Reports' heading, in an owner's words (it once read "Real-time analytics … catalog velocity"). */
export function ReportsCommandHeader({ lang, title, subtitle }: ReportsCommandHeaderProps) {
  const isAr = lang === "ar";

  return (
    <AdminPageHeader
      icon={BarChart3}
      title={title || (isAr ? "التقارير" : "Reports")}
      description={
        subtitle ||
        (isAr
          ? "ما بعت، وما ربحت، وأين المال."
          : "What you sold, what you made, and where the money is.")
      }
    />
  );
}
