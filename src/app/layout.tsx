import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://bliss-gestao.vercel.app"),
  openGraph: {
    title: "Bliss · Gestão",
    description: "Sistema interno de gestão do Bliss Aqua Clube",
    siteName: "Bliss",
    locale: "pt_BR",
    type: "website",
    images: [{ url: "/capa.jpg", width: 1200, height: 630, alt: "Bliss Aqua Clube" }],
  },
  twitter: { card: "summary_large_image", images: ["/capa.jpg"] },
  title: { default: "Bliss · Gestão", template: "%s · Bliss" },
  description: "Sistema interno de gestão do Bliss",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Bliss", statusBarStyle: "default" },
  icons: { icon: "/logo-simbolo.png", apple: "/logo-simbolo.png" },
};

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
