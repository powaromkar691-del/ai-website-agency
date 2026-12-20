import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AgencyShell } from "./components/agency-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgencyOS | See the shape of the work",
  description: "A clear view of discovery, research, and website production.",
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
