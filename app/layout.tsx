// [官網 primeliving-web] app/layout.tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import RecentBookingsToast from "@/components/RecentBookingsToast";
import BuddyAIAssistant from "@/components/BuddyAIAssistant";
import BuddyProactiveCare from "@/components/BuddyProactiveCare";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// ★ 更新為 2027 全新年度 SEO 標題與描述
export const metadata: Metadata = {
  title: "佳寓 PrimeLiving | 2027 香港直營高品質學生及青年公寓",
  description:
    "2027 全新學年及年度現已開放預訂！專為赴港留學生與高才精英打造的星級理想家，提供拎包入住、官方直營零中介費、專業管家服務。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-HK"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased light print:h-auto`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col relative bg-slate-50 text-slate-900 print:block print:h-auto print:overflow-visible print:bg-white"
      >
        <div className="contents print:hidden">
          <Navbar />
        </div>

        <main className="flex-grow flex flex-col print:block print:h-auto print:overflow-visible">
          {children}
        </main>

        {/* 列印正式合約 PDF 時自動隱藏官網頁尾、預訂吐司與 Buddy 新年浮動組件 */}
        <div className="contents print:hidden">
          <Footer />
          <RecentBookingsToast />
          <BuddyProactiveCare />
          <BuddyAIAssistant />
        </div>
      </body>
    </html>
  );
}
