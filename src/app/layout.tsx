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

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f4ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1215" },
  ],
  width: "device-width",
  initialScale: 1,
};

const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen">
        <MotionRoot>{children}</MotionRoot>
      </body>
    </html>
  );
}
