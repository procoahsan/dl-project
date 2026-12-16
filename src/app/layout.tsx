import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { MotionRoot } from "@/components/motion";

export const metadata: Metadata = {
  title: "Mamba vs ViT · Skin lesion segmentation on ISIC 2018",
  description:
    "Research demonstration comparing VM-UNet and a ViT-B/16 2D UNETR on ISIC 2018 lesion segmentation: accuracy, cost and evidence from saved predictions. No clinical use.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#f6f4ee", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <MotionRoot>{children}</MotionRoot>
      </body>
    </html>
  );
}
