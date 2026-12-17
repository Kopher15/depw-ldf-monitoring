import type { Metadata, Viewport } from "next";
import { Source_Sans_3, Source_Serif_4 } from "next/font/google";
import { auth } from "@/auth";
import { Providers } from "@/components/providers";
import { SessionLifecycle } from "@/components/session-lifecycle";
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

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const preview = !isAuthConfigured();
  const session = preview ? null : await auth();
  const initialRole = (session?.user?.role as AppRole | undefined) ?? "secretary";
  const shellUser = session?.user
    ? {
        name: session.user.name ?? null,
        email: session.user.email ?? null,
      }
    : preview
      ? { name: "Preview User", email: "preview@local" }
      : null;

  return (
    <html
      lang="en"
      className={`${sourceSans.variable} ${sourceSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <Providers
          isPreview={preview}
          initialRole={initialRole}
          shellUser={shellUser}
        >
          <SessionLifecycle enabled={!preview} />
          {children}
        </Providers>
      </body>
    </html>
  );
}
