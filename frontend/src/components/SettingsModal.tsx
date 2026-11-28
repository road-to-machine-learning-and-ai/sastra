import { memo, useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { X, Sliders } from "lucide-react";
import { setAuthModalOpen, updateUserProfile } from "../features/auth/authSlice";
import { useUpdateProfileMutation } from "../features/auth/authApi";
import { KbachCorner } from "./KhmerOrnaments";
import { toast } from "react-hot-toast";
import type { RootState } from "../store";
import { useTranslation } from "../i18n/useTranslation";
import type { SettingsTab } from "./settings/types";
import { useVoicePreview } from "./settings/useVoicePreview";
import { SettingsTabBar } from "./settings/SettingsTabBar";
import { AccountTab } from "./settings/AccountTab";
import { GeneralTab } from "./settings/GeneralTab";
import { AppearanceTab } from "./settings/AppearanceTab";
import { ProviderTab } from "./settings/ProviderTab";
import { PrivacyTab } from "./settings/PrivacyTab";

export type { SettingsTab } from "./settings/types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: SettingsTab;
}

export default memo(function SettingsModal({ open, onClose, initialTab = "general" }: SettingsModalProps) {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const { user, isAuthenticated, isGuest } = useSelector((s: RootState) => s.auth);
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  // Profile Edit State
  const [updateProfileApi, { isLoading: isUpdatingProfile }] = useUpdateProfileMutation();
  const [nameInput, setNameInput] = useState(user?.name || "");
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar || "");
  const [selectedVoice, setSelectedVoice] = useState(() => {
    return localStorage.getItem("sastra_voice") || "km-KH-PisethNeural";
  });
  const { previewingVoice, setPreviewingVoice, previewAudioRef, handlePreviewVoice } = useVoicePreview();

  useEffect(() => {
    if (open) {
      if (initialTab) setActiveTab(initialTab);
      setNameInput(user?.name || "");
      setAvatarPreview(user?.avatar || "");
    } else {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      setPreviewingVoice(null);
    }
  }, [open, initialTab, user, previewAudioRef, setPreviewingVoice]);

  if (!open) return null;

  const handleSaveProfile = async () => {
    const name = nameInput.trim();
    if (name.length < 2 || name.length > 60) {
      toast.error("Display name must be between 2 and 60 characters.");
      return;
    }

    if (!isAuthenticated || isGuest) {
      toast.error("Sign in with an account to update your profile.");
      onClose();
      dispatch(setAuthModalOpen(true));
      return;
    }

    try {
      const updated = await updateProfileApi({
        name,
        avatar: avatarPreview,
      }).unwrap();
      dispatch(updateUserProfile({
        name: updated.name,
        avatar: updated.avatar || "",
      }));
      toast.success("Profile updated successfully.");
    } catch (error) {
      const apiError = error as { status?: number; data?: { detail?: string } };
      const message = apiError.data?.detail
        || (apiError.status === 401 ? "Session expired. Please sign in again." : "Could not save your profile. Please try again.");
      toast.error(message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-fade-in select-none">
      {/* Dark Solid Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Main Settings Modal Card (Solid Basalt Background) */}
      <div className="relative z-10 flex h-[88vh] max-h-[760px] w-full max-w-3xl flex-col rounded-3xl border-2 border-line-strong bg-surface shadow-2xl shadow-black/25 dark:shadow-black overflow-hidden">
        {/* Ornate Corner Elements */}
        <div className="absolute top-2 left-2 text-amber-700/30 dark:text-gold/30 pointer-events-none">
          <KbachCorner className="h-5 w-5" />
        </div>
        <div className="absolute top-2 right-2 rotate-90 text-amber-700/30 dark:text-gold/30 pointer-events-none">
          <KbachCorner className="h-5 w-5" />
        </div>

        {/* ── Modal Header ── */}
        <div className="flex items-center justify-between border-b border-line p-4 sm:p-5 bg-gradient-to-b from-raised to-surface shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-raised to-surface border border-gold/50 text-amber-700 dark:text-gold shadow-md">
              <Sliders className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading text-base sm:text-lg font-bold text-amber-800 dark:text-gold tracking-tight flex items-center gap-2">
                <span>{t.settings.title}</span>
              </h2>
              <p className="font-khmer text-[13px] text-stone-600 dark:text-stone-400 mt-0.5">
                {
                  {
                    general: t.settings.prefs.descGeneral,
                    appearance: t.settings.prefs.descAppearance,
                    provider: t.settings.prefs.descModels,
                    account: t.settings.prefs.descAccount,
                    privacy: t.settings.prefs.descPrivacy,
                  }[activeTab]
                }
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-line-strong bg-surface text-stone-500 dark:text-stone-400 hover:text-amber-700 dark:hover:text-gold hover:border-gold/60 transition-all cursor-pointer"
            aria-label={t.settings.close}
            title={t.settings.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ── Tab Selector Navigation ── */}
        <SettingsTabBar activeTab={activeTab} onSelect={setActiveTab} />

        {/* ── Scrollable Tab Content ── */}
        <div className="flex-1 overflow-y-auto scrollbar-thin p-4 sm:p-6 space-y-5 bg-surface">
          {activeTab === "general" && (
            <GeneralTab
              selectedVoice={selectedVoice}
              setSelectedVoice={setSelectedVoice}
              previewingVoice={previewingVoice}
              onPreviewVoice={handlePreviewVoice}
            />
          )}

          {activeTab === "account" && (
            <AccountTab
              onClose={onClose}
              nameInput={nameInput}
              setNameInput={setNameInput}
              avatarPreview={avatarPreview}
              setAvatarPreview={setAvatarPreview}
              isUpdatingProfile={isUpdatingProfile}
              onSaveProfile={handleSaveProfile}
            />
          )}

          {/* TAB 2: WALLPAPERS & APPEARANCE */}
          {activeTab === "appearance" && (
            <AppearanceTab />
          )}

          {/* TAB 3: AI ENGINE & PROVIDER */}
          {activeTab === "provider" && (
            <ProviderTab />
          )}

          {/* TAB 4: PRIVACY & STORAGE */}
          {activeTab === "privacy" && (
            <PrivacyTab />
          )}
        </div>

        {/* ── Modal Footer ── */}
        <div className="flex items-center justify-between border-t border-line p-3.5 sm:p-4 bg-panel shrink-0">
          <span />
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-gold px-5 py-2 text-[13px] font-semibold text-black hover:brightness-110 transition cursor-pointer"
          >
            {t.settings.prefs.done}
          </button>
        </div>
      </div>
    </div>
  );
});
