import { ClientOnly } from "@/components/common/ClientOnly";
import { SettingsScratch } from "@/components/settings/SettingsScratch";

export default function SettingsPlaceholder() {
  return (
    <div className="p-container-margin">
      <h1 className="text-headline text-text-primary">Settings</h1>
      <p className="mt-stack-gap max-w-md text-body text-text-secondary">
        Preferences, theme picker and backup vault land in Sprint 06 (screens
        14–16).
      </p>
      {/* S01-T06: proves the provider seam without any Dexie dependency. */}
      <ClientOnly>
        <SettingsScratch />
      </ClientOnly>
    </div>
  );
}
