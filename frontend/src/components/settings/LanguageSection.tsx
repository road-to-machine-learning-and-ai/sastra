import { useDispatch, useSelector } from "react-redux";
import { setReplyLanguage, setResponseLanguage, type ReplyLanguage } from "../../features/chat/chatSlice";
import { SUPPORTED_LANGUAGES } from "../LanguageDropdown";
import type { RootState } from "../../store";
import { cn } from "../../lib/utils";
import { useTranslation } from "../../i18n/useTranslation";
import { SettingsSection } from "./SettingsSection";

const OPTION =
  "flex flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-2.5 text-center transition-colors cursor-pointer";
const OPTION_ON = "border-gold bg-gold/15 text-amber-800 dark:text-gold";
const OPTION_OFF = "border-line bg-surface text-stone-700 dark:text-stone-300 hover:border-gold/50 hover:bg-raised";

/** Language of menus, buttons and labels. */
export function InterfaceLanguageSection() {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const current = useSelector((s: RootState) => s.chat.responseLanguage || "km");

  return (
    <SettingsSection title={t.settings.prefs.interfaceLanguage} description={t.settings.prefs.interfaceLanguageDesc}>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label={t.settings.prefs.interfaceLanguage}>
        {SUPPORTED_LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            role="radio"
            aria-checked={current === lang.code}
            onClick={() => dispatch(setResponseLanguage(lang.code))}
            className={cn(OPTION, current === lang.code ? OPTION_ON : OPTION_OFF)}
          >
            <span className="text-xl" aria-hidden="true">{lang.flag}</span>
            <span className="font-khmer text-[13px] font-semibold">{lang.name}</span>
            {lang.enName !== lang.name && <span className="text-xs text-stone-500 dark:text-stone-400">{lang.enName}</span>}
          </button>
        ))}
      </div>
    </SettingsSection>
  );
}

/** Language of the AI's answers; "Auto" answers in the language you write in. */
export function ReplyLanguageSection() {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const current = useSelector((s: RootState) => s.chat.replyLanguage || "auto");
  const options: { code: ReplyLanguage; flag: string; name: string; sub: string }[] = [
    { code: "auto", flag: "✨", name: t.settings.prefs.replyAuto, sub: t.settings.prefs.replyAutoDesc },
    ...SUPPORTED_LANGUAGES.map((l) => ({ code: l.code as ReplyLanguage, flag: l.flag, name: l.name, sub: l.enName })),
  ];

  return (
    <SettingsSection title={t.settings.prefs.replyLanguage} description={t.settings.prefs.replyLanguageDesc}>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" role="radiogroup" aria-label={t.settings.prefs.replyLanguage}>
        {options.map((o) => (
          <button
            key={o.code}
            type="button"
            role="radio"
            aria-checked={current === o.code}
            onClick={() => dispatch(setReplyLanguage(o.code))}
            className={cn(OPTION, current === o.code ? OPTION_ON : OPTION_OFF)}
          >
            <span className="text-xl" aria-hidden="true">{o.flag}</span>
            <span className="font-khmer text-[13px] font-semibold">{o.name}</span>
            {o.sub !== o.name && <span className="text-xs text-stone-500 dark:text-stone-400">{o.sub}</span>}
          </button>
        ))}
      </div>
    </SettingsSection>
  );
}
