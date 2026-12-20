import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AgencyShell } from "./components/agency-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Northstar Studio | AI agency operations",
  description:
    "An AI-assisted agency workspace for business discovery, evidence-backed research, lead management, website production, quality review, and deployment tracking.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" data-theme="dark">
      <body>
        <AgencyShell>{children}</AgencyShell>
      </body>
    </html>
  );
}
