import type { Metadata } from "next";
import { Source_Sans_3, Source_Serif_4 } from "next/font/google";
import { auth } from "@/auth";
import { Providers } from "@/components/providers";
import { isAuthConfigured } from "@/lib/env";
import type { AppRole } from "@/components/role-context";
import "./globals.css";

const sourceSans = Source_Sans_3({
  variable: "--font-sans",
  subsets: ["latin"],
});

const sourceSerif = Source_Serif_4({
  variable: "--font-display",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "DEPW LDF Monitoring",
  description:
    "Planning Division internal portal — Local Development Fund project monitoring (CPDO to ABC).",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const preview = !isAuthConfigured();
  const session = preview ? null : await auth();
  const initialRole = (session?.user?.role as AppRole | undefined) ?? "secretary";

  return (
    <html
      lang="en"
      className={`${sourceSans.variable} ${sourceSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <Providers isPreview={preview} initialRole={initialRole}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
