import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WideView Diagnostics",
  description: "Root-cause diagnostics with blast-radius mapping and safety gates.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
