import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import "./globals.css";
import { cn } from "@/lib/utils";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "RoboTaxi Feedback System",
  description: "Passenger feedback management and analytics for RoboTaxi services",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={cn(
          geistSans.variable,
          geistMono.variable,
          "antialiased min-h-screen bg-background font-[family-name:var(--font-geist-sans)]"
        )}
      >
        <nav className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <div className="container mx-auto flex h-14 items-center px-4">
            <Link href="/" className="mr-6 flex items-center space-x-2 font-bold">
              Robotaxi 反馈管理平台
            </Link>
            <div className="flex items-center space-x-6 text-sm font-medium">
              <Link
                href="/feedback"
                className="transition-colors hover:text-foreground/80 text-foreground/60"
              >
                反馈列表
              </Link>
              <Link
                href="/dashboard"
                className="transition-colors hover:text-foreground/80 text-foreground/60"
              >
                数据看板
              </Link>
              <Link
                href="/analysis"
                className="transition-colors hover:text-foreground/80 text-foreground/60"
              >
                AI 分析
              </Link>
              <Link
                href="/ingest"
                className="transition-colors hover:text-foreground/80 text-foreground/60"
              >
                数据导入
              </Link>
            </div>
          </div>
        </nav>
        <main className="container mx-auto px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
