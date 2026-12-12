import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { AppProviders } from "@/components/providers/app-providers";
import { GlobalByokKeyDialog } from "@/features/analysis/components/byok-key-dialog";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Job Matcher",
  description:
    "AI Job Matcher helps you filter opportunities and analyze job fit.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col">
        <AppProviders>
          <AppHeader />
          <GlobalByokKeyDialog />
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
