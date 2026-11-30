import { memo, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Cpu, Palette, ShieldCheck, Sliders, SlidersHorizontal, User as UserIcon } from "lucide-react";
import { toast } from "react-hot-toast";
import { setAuthModalOpen, updateUserProfile } from "../features/auth/authSlice";
import { useUpdateProfileMutation } from "../features/auth/authApi";
import type { RootState } from "../store";
import { useTranslation } from "../i18n/useTranslation";
import { navigate } from "../lib/route";
import { cn } from "../lib/utils";
import { SidebarToggle } from "./SidebarToggle";
import type { SettingsTab } from "./settings/types";
import { useVoicePreview } from "./settings/useVoicePreview";
import { AccountTab } from "./settings/AccountTab";
import { GeneralTab } from "./settings/GeneralTab";
import { AppearanceTab } from "./settings/AppearanceTab";
import { ProviderTab } from "./settings/ProviderTab";
import { PrivacyTab } from "./settings/PrivacyTab";

export type { SettingsTab } from "./settings/types";

/**
 * Settings as a full page (#/settings/<tab>), laid out like Documents and News: a page header,
 * the tabs as a sticky list on the left (a row of pills on phones), and the tab's sections.
 * Changes apply as they're made, so there's nothing to confirm or close.
 */
export default memo(function SettingsPage({ tab = "general" }: { tab?: SettingsTab }) {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const { user, isAuthenticated, isGuest } = useSelector((s: RootState) => s.auth);
  // Local state answers clicks instantly; the URL follows, and Back/Forward flow in through `tab`.
  const [activeTab, setActiveTab] = useState<SettingsTab>(tab);
  useEffect(() => setActiveTab(tab), [tab]);
  const select = (next: SettingsTab) => {
    setActiveTab(next);
    navigate({ name: "settings", tab: next });
  };

  // Profile edit state
  const [updateProfileApi, { isLoading: isUpdatingProfile }] = useUpdateProfileMutation();
  const [nameInput, setNameInput] = useState(user?.name || "");
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar || "");
  useEffect(() => {
    setNameInput(user?.name || "");
    setAvatarPreview(user?.avatar || "");
  }, [user]);

  const [selectedVoice, setSelectedVoice] = useState(() => localStorage.getItem("sastra_voice") || "km-KH-PisethNeural");
  const { previewingVoice, setPreviewingVoice, previewAudioRef, handlePreviewVoice } = useVoicePreview();
  // Leaving the page stops a voice preview that's still playing.
  useEffect(
    () => () => {
      previewAudioRef.current?.pause();
      previewAudioRef.current = null;
      setPreviewingVoice(null);
    },
    [previewAudioRef, setPreviewingVoice],
  );

  const handleSaveProfile = async () => {
    const name = nameInput.trim();
    if (name.length < 2 || name.length > 60) {
      toast.error("Display name must be between 2 and 60 characters.");
      return;
    }
    if (!isAuthenticated || isGuest) {
      toast.error("Sign in with an account to update your profile.");
      dispatch(setAuthModalOpen(true));
      return;
    }
    try {
      const updated = await updateProfileApi({ name, avatar: avatarPreview }).unwrap();
      dispatch(updateUserProfile({ name: updated.name, avatar: updated.avatar || "" }));
      toast.success("Profile updated successfully.");
    } catch (error) {
      const apiError = error as { status?: number; data?: { detail?: string } };
      const message = apiError.data?.detail
        || (apiError.status === 401 ? "Session expired. Please sign in again." : "Could not save your profile. Please try again.");
      toast.error(message);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: typeof Cpu; description: string }[] = [
    { id: "general", label: t.settings.prefs.tabGeneral, icon: SlidersHorizontal, description: t.settings.prefs.descGeneral },
    { id: "appearance", label: t.settings.tabs.appearance, icon: Palette, description: t.settings.prefs.descAppearance },
    { id: "provider", label: t.settings.tabs.models, icon: Cpu, description: t.settings.prefs.descModels },
    { id: "account", label: t.settings.prefs.tabAccount, icon: UserIcon, description: t.settings.prefs.descAccount },
    { id: "privacy", label: t.settings.prefs.tabPrivacy, icon: ShieldCheck, description: t.settings.prefs.descPrivacy },
  ];
  const current = tabs.find((x) => x.id === activeTab) ?? tabs[0];

  return (
    // h-full, not flex-1: the wrapper App puts this in isn't a flex container, so only an
    // explicit height makes this box (rather than the clipped page behind it) the scroller.
    <div className="relative h-full min-h-0 overflow-y-auto scrollbar-thin" data-scroll-root>
      <div className="mx-auto max-w-[1400px] px-3 pb-12 pt-4 sm:px-5 lg:px-6">
        {/* ── Page header ── */}
        <header className="flex min-w-0 items-center gap-2.5">
          <SidebarToggle />
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-amber-700 dark:text-gold">
            <Sliders className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate font-heading text-lg font-bold leading-none text-foreground">{t.settings.title}</h1>
            <p className="mt-0.5 truncate font-khmer text-[11px] text-muted-foreground">{current.description}</p>
          </div>
        </header>

        <div className="mt-5 grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
          {/* ── Tabs: pills on phones, a sticky list on desktop ── */}
          <nav
            role="tablist"
            aria-label={t.settings.title}
            aria-orientation="vertical"
            className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none lg:sticky lg:top-4 lg:flex-col lg:gap-1 lg:self-start lg:overflow-visible lg:pb-0"
          >
            {tabs.map(({ id, label, icon: Icon }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`settings-tab-${id}`}
                  aria-selected={selected}
                  aria-controls="settings-panel"
                  onClick={() => select(id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                    "lg:flex lg:w-full lg:gap-3 lg:rounded-xl lg:px-2.5 lg:py-2 lg:text-[13px]",
                    selected
                      ? "bg-gold text-black shadow-sm lg:bg-gold/10 lg:text-amber-800 lg:shadow-none lg:ring-1 lg:ring-inset lg:ring-gold/40 lg:dark:text-gold"
                      : "border border-line bg-surface/60 text-muted-foreground hover:border-gold/30 hover:text-foreground lg:border-transparent lg:bg-transparent lg:hover:bg-raised",
                  )}
                >
                  <span
                    className={cn(
                      "flex shrink-0 items-center justify-center lg:h-8 lg:w-8 lg:rounded-lg",
                      selected ? "lg:bg-gold/15 lg:text-amber-700 lg:dark:text-gold" : "lg:bg-raised/70",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                  </span>
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>

          {/* ── The selected tab ── */}
          <div id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${activeTab}`} className="min-w-0 max-w-3xl space-y-5">
            {activeTab === "general" && (
              <GeneralTab selectedVoice={selectedVoice} setSelectedVoice={setSelectedVoice} previewingVoice={previewingVoice} onPreviewVoice={handlePreviewVoice} />
            )}
            {activeTab === "account" && (
              <AccountTab
                // Nothing to close on a page; signing in opens its dialog over it.
                onClose={() => {}}
                nameInput={nameInput}
                setNameInput={setNameInput}
                avatarPreview={avatarPreview}
                setAvatarPreview={setAvatarPreview}
                isUpdatingProfile={isUpdatingProfile}
                onSaveProfile={handleSaveProfile}
              />
            )}
            {activeTab === "appearance" && <AppearanceTab />}
            {activeTab === "provider" && <ProviderTab />}
            {activeTab === "privacy" && <PrivacyTab />}
          </div>
        </div>
      </div>
    </div>
  );
});
