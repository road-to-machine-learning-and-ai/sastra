import { Cpu, Palette, ShieldCheck, SlidersHorizontal, User as UserIcon } from "lucide-react";
import { cn } from "../../lib/utils";
import { useTranslation } from "../../i18n/useTranslation";
import type { SettingsTab } from "./types";

export function SettingsTabBar({
  activeTab,
  onSelect,
}: {
  activeTab: SettingsTab;
  onSelect: (tab: SettingsTab) => void;
}) {
  const { t } = useTranslation();
  const tabs: { id: SettingsTab; label: string; icon: typeof Cpu }[] = [
    { id: "general", label: t.settings.prefs.tabGeneral, icon: SlidersHorizontal },
    { id: "appearance", label: t.settings.tabs.appearance, icon: Palette },
    { id: "provider", label: t.settings.tabs.models, icon: Cpu },
    { id: "account", label: t.settings.prefs.tabAccount, icon: UserIcon },
    { id: "privacy", label: t.settings.prefs.tabPrivacy, icon: ShieldCheck },
  ];

  return (
    <div role="tablist" className="flex items-center gap-1 border-b border-line bg-surface px-3 sm:px-5 py-2 shrink-0 overflow-x-auto scrollbar-none">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={activeTab === id}
          onClick={() => onSelect(id)}
          className={cn(
            "flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors cursor-pointer shrink-0",
            activeTab === id
              ? "bg-gold/15 text-amber-800 dark:text-gold ring-1 ring-inset ring-gold/40"
              : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-raised",
          )}
        >
          <Icon className="h-4 w-4" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
