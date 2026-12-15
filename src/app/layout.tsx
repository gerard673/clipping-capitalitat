import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Recull de premsa · Barcelona 2026",
  description: "Classificació dels reculls de premsa de Barcelona 2026 Capital Mundial de l'Arquitectura",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ca">
      <body>{children}</body>
    </html>
  );
}
