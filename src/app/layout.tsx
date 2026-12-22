import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";
import { Toaster } from "@/components/ui/Toast";

const appName = process.env.NEXT_PUBLIC_APP_NAME || "JO Courier";

export const metadata: Metadata = {
  title: { default: appName, template: `%s · ${appName}` },
  description: "Smart delivery management — track, dispatch, deliver.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: appName, statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0e1b2a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body className="min-h-screen font-sans antialiased bg-paper text-ink">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
