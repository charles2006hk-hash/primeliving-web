// [官網 primeliving-web] app/layout.tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import RecentBookingsToast from "@/components/RecentBookingsToast";
import BuddyAIAssistant from "@/components/BuddyAIAssistant";
// ★ 移除 Git 儲存庫中不存在的 BuddyProactiveCare 以修復 Turbopack Module not found 錯誤

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "佳寓 PrimeLiving | 香港直營高品質學生公寓",
  description:
    "專為赴港留學生與高才精英打造的星級理想家，提供拎包入住、官方直營、專業管家服務。",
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
      {/* ★ 加入 print:bg-white print:overflow-visible，確保租客列印 4 頁雙語電子合約時不被截斷 */}
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col relative bg-slate-50 text-slate-900 print:block print:h-auto print:overflow-visible print:bg-white"
      >
        {/* ★ 列印正式合約 PDF 時自動隱藏官網導覽列 */}
        <div className="contents print:hidden">
          <Navbar />
        </div>

        <main className="flex-grow flex flex-col print:block print:h-auto print:overflow-visible">
          {children}
        </main>

        {/* ★ 列印正式合約 PDF 時自動隱藏官網頁尾、預訂吐司與 AI 客服浮動視窗 */}
        <div className="contents print:hidden">
          <Footer />
          <RecentBookingsToast />
          <BuddyAIAssistant />
        </div>
      </body>
    </html>
  );
}
