import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Server, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { resetChat } from "../../features/chat/chatSlice";
import { clearAllConversations } from "../../features/conversations/conversationsSlice";
import type { RootState } from "../../store";
import { useTranslation } from "../../i18n/useTranslation";
import { SettingsSection } from "./SettingsSection";

/** What's stored where, and deleting the conversations kept in this browser. */
export function PrivacyTab() {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const count = useSelector((s: RootState) => s.conversations.list.length);
  const [confirming, setConfirming] = useState(false);

  const handleClear = () => {
    dispatch(resetChat());
    dispatch(clearAllConversations());
    setConfirming(false);
    toast.success(t.settings.prefs.cleared);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <SettingsSection title={t.settings.prefs.localTitle} description={t.settings.prefs.localBody}>
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 dark:bg-rose-950/30 p-3" role="alert">
            <p className="w-full font-khmer text-[13px] text-rose-700 dark:text-rose-200">{t.settings.prefs.confirmClear}</p>
            <button
              type="button"
              onClick={handleClear}
              className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-500 transition cursor-pointer"
            >
              {t.settings.prefs.confirmYes}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="rounded-lg border border-line-strong px-3.5 py-1.5 text-[13px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-raised transition cursor-pointer"
            >
              {t.settings.prefs.cancel}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={count === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/10 px-3.5 py-2 text-[13px] font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" />
            {t.settings.prefs.clearAll}
            {count > 0 && <span className="tabular-nums text-rose-600/80 dark:text-rose-300/80">({count})</span>}
          </button>
        )}
      </SettingsSection>

      <SettingsSection title={t.settings.prefs.serverTitle}>
        <p className="flex gap-2.5 font-khmer text-[13px] leading-relaxed text-stone-700 dark:text-stone-300">
          <Server className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-gold/80" aria-hidden="true" />
          <span>{t.settings.prefs.serverBody}</span>
        </p>
      </SettingsSection>
    </div>
  );
}
