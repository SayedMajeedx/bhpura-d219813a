import { Home } from "lucide-react";
import { homeMode, homeModeLabel } from "@/features/dashboard/lib/home-mode";
import type { StaffMember } from "@/features/team/lib/team-shared";

/**
 * What a member opens the admin on: the dashboard, or "Today's work" with what it holds
 * (`homeMode`, the same rule the home page follows), so an owner knows why a member's home
 * looks different from their own.
 */
export function MemberHomeLine({ member, isAr }: { member: StaffMember; isAr: boolean }) {
  const permissions = member.permissions ?? [];
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <Home className="h-3 w-3 shrink-0" aria-hidden />
      {homeModeLabel(homeMode(member), permissions, isAr ? "ar" : "en", member.role)}
    </span>
  );
}
