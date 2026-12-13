import type { Metadata } from "next";
import { product } from "../lib/product";
import "./globals.css";

export const metadata: Metadata = {
  title: product.name,
  description: product.description,
  icons: product.logo ? { icon: product.logo } : undefined,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
