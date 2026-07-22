import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScaffoldOS",
  description: "The AI Operating System for Modern Scaffolding Companies",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}
