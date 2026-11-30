import { PanelLeft } from "lucide-react";
import { useTranslation } from "../i18n/useTranslation";
import { useSidebarControl } from "../lib/sidebarControl";
import { cn } from "../lib/utils";

/**
 * Brings the navigation back on pages that hide the Topbar. Like the Topbar's button it is
 * always shown on mobile (opens the drawer) and on desktop only while the sidebar is collapsed.
 */
export function SidebarToggle({ className }: { className?: string }) {
  const control = useSidebarControl();
  const { t } = useTranslation();
  if (!control) return null;
  return (
    <button
      type="button"
      onClick={control.toggle}
      title={`${t.nav.expandSidebar} (Ctrl+B)`}
      aria-label={t.nav.expandSidebar}
      className={cn(
        "h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface text-gold/80 shadow-xs transition-colors hover:border-gold/60 hover:bg-raised hover:text-gold cursor-pointer",
        control.collapsed ? "flex" : "flex md:hidden",
        className,
      )}
    >
      <PanelLeft className="h-4 w-4 text-gold" />
    </button>
  );
}
