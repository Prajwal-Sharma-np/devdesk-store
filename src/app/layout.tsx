import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DevDesk Store | Curated Desk Gear & Developer Hardware",
  description:
    "Shop developer hardware, ergonomic desk accessories, audio gear, and stationery with real-time inventory and order tracking.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
