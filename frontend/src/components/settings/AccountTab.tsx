import { useDispatch, useSelector } from "react-redux";
import { UserPlus } from "lucide-react";
import { setAuthMode, setAuthModalOpen } from "../../features/auth/authSlice";
import type { RootState } from "../../store";
import { useTranslation } from "../../i18n/useTranslation";
import { ProfileEditor } from "./ProfileEditor";
import { SettingsSection } from "./SettingsSection";

interface AccountTabProps {
  onClose: () => void;
  nameInput: string;
  setNameInput: (name: string) => void;
  avatarPreview: string;
  setAvatarPreview: (avatar: string) => void;
  isUpdatingProfile: boolean;
  onSaveProfile: () => void;
}

/** Profile for signed-in members; guests (who can't save a profile) get an invitation to sign up. */
export function AccountTab(props: AccountTabProps) {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const isGuest = useSelector((s: RootState) => s.auth.isGuest);

  if (isGuest) {
    const openAuth = (mode: "signup" | "signin") => {
      dispatch(setAuthMode(mode));
      dispatch(setAuthModalOpen(true));
      props.onClose();
    };
    return (
      <div className="animate-fade-in">
        <SettingsSection title={t.settings.prefs.guestTitle} description={t.settings.prefs.guestBody}>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openAuth("signup")}
              className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2 text-[13px] font-semibold text-black hover:brightness-110 transition cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              {t.topbar.createAccount}
            </button>
            <button
              type="button"
              onClick={() => openAuth("signin")}
              className="rounded-xl border border-line-strong px-4 py-2 text-[13px] font-semibold text-stone-800 dark:text-stone-200 hover:border-gold/60 hover:text-amber-700 dark:hover:text-gold transition cursor-pointer"
            >
              {t.topbar.signIn}
            </button>
          </div>
        </SettingsSection>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <ProfileEditor {...props} />
    </div>
  );
}
