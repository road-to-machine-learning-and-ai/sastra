import { BackgroundThemeSection } from "./BackgroundThemeSection";
import { WallpaperSettingsSection } from "./WallpaperSettingsSection";
import { FontPicker } from "./FontPicker";
import { WallpaperGallery } from "./WallpaperGallery";

export function AppearanceTab() {
  return (
    <div className="space-y-4 animate-fade-in">
      <BackgroundThemeSection />
      <WallpaperSettingsSection />
      <WallpaperGallery />
      <FontPicker />
    </div>
  );
}
