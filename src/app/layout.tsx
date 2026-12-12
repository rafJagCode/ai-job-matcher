import type { Metadata } from "next";
import type { ReactNode } from "react";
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
      <body>
        <AppProviders>
          <GlobalByokKeyDialog />
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
