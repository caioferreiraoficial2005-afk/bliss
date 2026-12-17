import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Bliss · Gestão", template: "%s · Bliss" },
  description: "Sistema interno de gestão do Bliss",
  robots: { index: false, follow: false },
  icons: { icon: "/icone.svg" },
};

export const viewport: Viewport = { themeColor: "#0d84a1" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
