import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { PWAProvider } from "@/components/providers/PWAProvider";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { AppToaster } from "@/components/providers/AppToaster";
import { PrivacyShieldOverlay } from "@/components/settings/PrivacyShieldOverlay";
import { UpdateToast } from "@/components/pwa/UpdateToast";
import {
  ACCENTS,
  ACCENT_STORAGE_KEY,
  DEFAULT_ACCENT,
  DEFAULT_THEME,
  THEMES,
  THEME_CHROME_COLOR,
  THEME_STORAGE_KEY,
} from "@/lib/theme-config";
import "./globals.css";

export const metadata: Metadata = {
  title: "AuraSpend",
  description:
    "Calendar-centric personal expense management & tactile financial health PWA. 100% offline-first.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "AuraSpend",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

// viewportFit=cover exposes env(safe-area-inset-*) for the glass chrome.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#007AFF",
};

/**
 * Pre-paint theme bootstrap (TECH §10.3, I07): applies the persisted
 * `data-theme` to <html> before first paint so a hard refresh never
 * flashes the default palette (theme, accent and the per-theme browser
 * chrome colour, P0-10). Reads the exact key/value space that
 * ThemeProvider persists. CSP note: hash/nonce this script at host
 * configuration time (DEVOPS §8.2 P1-4).
 */
const THEME_BOOTSTRAP = `(function(){var d=document.documentElement;var t;try{t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});}catch(e){}if(${JSON.stringify(THEMES)}.indexOf(t)===-1){t=${JSON.stringify(
  DEFAULT_THEME,
)};}d.dataset.theme=t;try{var a=localStorage.getItem(${JSON.stringify(
  ACCENT_STORAGE_KEY,
)});if(${JSON.stringify(ACCENTS)}.indexOf(a)===-1){a=${JSON.stringify(DEFAULT_ACCENT)};}d.dataset.accent=a;}catch(e){d.dataset.accent=${JSON.stringify(DEFAULT_ACCENT)};}var c=${JSON.stringify(
  THEME_CHROME_COLOR,
)}[t];var m=document.querySelector('meta[name="theme-color"]');if(m&&c){m.setAttribute("content",c);}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: the bootstrap mutates data-theme pre-hydration.
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
        <ThemeProvider>
          <PWAProvider>
            <StorageProvider>
              {children}
              <PrivacyShieldOverlay />
              <UpdateToast />
              <AppToaster />
            </StorageProvider>
          </PWAProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
