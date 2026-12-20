import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DXP Courier",
  description: "From warehouse to doorstep — fast, reliable delivery service",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
