// [官網 primeliving-web] components/Footer.tsx
'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MapPin } from 'lucide-react';

/** 依香港時區 (UTC+8) 取得年份，避免跨年首日 00:00–08:00 因伺服器 UTC 時差仍顯示舊年份 */
function getHKCopyrightYear(): number {
  try {
    const hkYear = Number(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Hong_Kong',
        year: 'numeric',
      }).format(new Date())
    );
    return hkYear || 2027;
  } catch {
    return new Date().getFullYear();
  }
}

export default function Footer() {
  const pathname = usePathname() || '';

  // 在租客沉浸式儀表板與免登入簽約頁自動隱藏 Footer
  if (
    pathname.startsWith('/tenant-portal/dashboard') ||
    pathname.startsWith('/sign') ||
    pathname.startsWith('/sales-sign')
  ) {
    return null;
  }

  const copyrightYear = getHKCopyrightYear();

  return (
    <footer className="bg-slate-900 text-slate-400 py-16 px-4 border-t border-slate-800 print:hidden">
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-5 gap-12 border-b border-white/10 pb-12">
        {/* 品牌介紹 */}
        <div className="col-span-1 md:col-span-2">
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-white p-1.5 rounded-lg inline-flex">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="Prime Living Logo" className="h-8 object-contain" />
            </div>
            <span className="font-black text-2xl text-white tracking-tight">PrimeLiving</span>
          </div>
          <p className="text-sm leading-relaxed mb-6 font-medium">
            佳寓，專注於提供高品質、直營管理的赴港學生及青年精英公寓服務。打造溫馨、安全、便捷的香港星級理想家。
          </p>
        </div>

        {/* 快捷連結 */}
        <div className="col-span-1">
          <h4 className="text-white font-bold mb-6">快捷導航</h4>
          <ul className="space-y-4 text-sm font-medium">
            <li>
              <Link href="/properties" className="hover:text-orange-500 transition-colors">
                2027 精選房源
              </Link>
            </li>
            <li>
              <Link href="/about" className="hover:text-orange-500 transition-colors">
                關於我們
              </Link>
            </li>
            <li>
              <Link href="/tenant-portal" className="hover:text-orange-500 transition-colors">
                租客入口
              </Link>
            </li>
          </ul>
        </div>

        {/* 服務區域 */}
        <div className="col-span-1">
          <h4 className="text-white font-bold mb-6">服務區域</h4>
          <ul className="space-y-4 text-sm font-medium">
            <li className="flex items-center gap-2">
              <MapPin size={14} /> 九龍區域 (理大/城大/浸大)
            </li>
            <li className="flex items-center gap-2">
              <MapPin size={14} /> 港島區域 (港大)
            </li>
            <li className="flex items-center gap-2">
              <MapPin size={14} /> 新界區域 (中大/教大)
            </li>
          </ul>
        </div>

        {/* 戰略聯營機構 (Strategic Partner) */}
        <div className="col-span-1">
          <h4 className="text-white font-bold mb-6 uppercase tracking-widest text-xs">
            戰略聯營機構
          </h4>
          <Link
            href="/partner"
            className="flex items-center gap-3 bg-white/5 p-3 rounded-xl border border-white/10 hover:bg-white/10 transition group"
            title="訪問 HK港灣之家"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/115.jpg"
              alt="HK港灣之家 Logo"
              className="h-10 w-10 object-contain rounded bg-white p-1 group-hover:scale-105 transition-transform"
            />
            <div>
              <p className="text-white text-sm font-bold leading-tight group-hover:text-orange-400 transition-colors">
                HK港灣之家
              </p>
              <p className="text-[10px] text-slate-500 mt-1 leading-tight">金港灣集團旗下</p>
            </div>
          </Link>
        </div>
      </div>

      <div className="max-w-7xl mx-auto mt-8 flex flex-col md:flex-row justify-between items-center gap-4 text-[10px] font-bold uppercase tracking-[0.15em]">
        <p>
          © {copyrightYear} PRIME LIVING PROPERTY(HK) MANAGEMENT LIMITED. ALL RIGHTS RESERVED.
        </p>
        <div className="flex flex-wrap gap-4">
          <Link href="/legal?tab=privacy" className="hover:text-white transition-colors">
            隱私政策 Privacy Policy
          </Link>
          <span className="text-slate-700">|</span>
          <Link href="/legal?tab=terms" className="hover:text-white transition-colors">
            服務條款 Terms &amp; Conditions
          </Link>
          <span className="text-slate-700">|</span>
          <Link href="/legal?tab=refund" className="hover:text-white transition-colors">
            取消與退款政策 Refund Policy
          </Link>
        </div>
      </div>
    </footer>
  );
}
