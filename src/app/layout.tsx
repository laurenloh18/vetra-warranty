import type { Metadata } from "next";
import { Bebas_Neue, Manrope } from "next/font/google";
import "./globals.css";

const display = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
});

const body = Manrope({
  subsets: ["latin"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "Vetra Warranty",
  description:
    "Authenticate and register your Vetra pickleball paddle warranty.",
  // Prefer /warranty/* icon URLs so Cloudflare’s existing warranty* proxy
  // serves the Vetra V mark on www (root /favicon.ico hits Shopify → 404).
  icons: {
    icon: [
      {
        url: "/warranty/favicon.ico",
        sizes: "48x48",
        type: "image/x-icon",
      },
      {
        url: "/warranty/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: "/warranty/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full`}>
      <body className="min-h-full flex flex-col antialiased">{children}</body>
    </html>
  );
}
