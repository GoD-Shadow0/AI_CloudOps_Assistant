import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "CloudOps | Deployment workspace",
  description:
    "Projects, deployment logs, incident analysis and operational reports.",
  icons: { icon: "/mark.svg" },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
