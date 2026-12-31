// [官網 primeliving-web] components/GuideAlertBar.tsx
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { ChevronRight, Flame, Sparkles } from 'lucide-react';
import { getHKDateParts } from '@/lib/buddy-intelligence';

interface GuideArticle {
  id: string;
  title: string;
  publishDate: string;
  category: string;
}

const GUIDE_CACHE_KEY = 'pl_hot_guide_v2_2027';
const GUIDE_CACHE_TTL_MS = 15 * 60 * 1000;

export default function GuideAlertBar() {
  const [latestGuide, setLatestGuide] = useState<GuideArticle | null>(null);

  const { year, month, day } = getHKDateParts();
  const targetYear = month === 12 && day >= 30 ? year + 1 : Math.max(2027, year);
  const isFestiveNY = (month === 12 && day >= 29) || month === 1 || (month === 2 && day <= 22);

  useEffect(() => {
    if (!db) return;
    let cancelled = false;

    async function loadHotGuide() {
      try {
        const cachedRaw = sessionStorage.getItem(GUIDE_CACHE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (Date.now() - parsed.ts < GUIDE_CACHE_TTL_MS && parsed.article) {
            if (!cancelled) setLatestGuide(parsed.article);
            return;
          }
        }
      } catch {
        // ignore storage error
      }

      try {
        const q = query(
          collection(db, 'guides'),
          where('isPublished', '==', true),
          where('isHot', '==', true),
          orderBy('publishDate', 'desc'),
          limit(1)
        );
        const snap = await getDocs(q);
        if (!cancelled && !snap.empty) {
          const article = {
            id: snap.docs[0].id,
            ...snap.docs[0].data(),
          } as GuideArticle;
          setLatestGuide(article);
          try {
            sessionStorage.setItem(
              GUIDE_CACHE_KEY,
              JSON.stringify({ ts: Date.now(), article })
            );
          } catch {
            // ignore
          }
        }
      } catch {
        // 若缺少索引或權限限制，靜默隱藏不阻斷首頁渲染
      }
    }

    loadHotGuide();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!latestGuide) return null;

  // 若資料庫舊置頂攻略標題仍寫「2026 赴港...」，跨年後前端平滑呈現為最新年度字樣
  const displayTitle = (latestGuide.title || '').replace(/2026/g, String(targetYear));
  const displayCategory = (latestGuide.category || '必讀攻略').replace(/2026/g, String(targetYear));

  return (
    <div className="w-full flex justify-center animate-in fade-in slide-in-from-bottom-2 duration-500 z-20 print:hidden">
      <Link
        href={`/guides/${latestGuide.id}`}
        className="group flex items-center gap-3 px-4 py-1.5 transition-all duration-300 max-w-full"
      >
        {/* 漸層徽章：元旦與新春檔期自動切換紅金賀歲樣式 */}
        <span
          className={`flex items-center gap-1 text-[11px] font-black text-white px-2.5 py-0.5 rounded shadow-sm shrink-0 tracking-widest ${
            isFestiveNY
              ? 'bg-gradient-to-r from-red-600 via-rose-600 to-amber-500'
              : 'bg-gradient-to-r from-orange-500 to-rose-500'
          }`}
        >
          {isFestiveNY ? (
            <Sparkles size={12} className="shrink-0 text-amber-200" />
          ) : (
            <Flame size={12} className="shrink-0" />
          )}
          {displayCategory}
        </span>

        {/* 標題文字 */}
        <div className="flex items-center gap-1.5 overflow-hidden">
          <p className="text-sm sm:text-base font-bold text-slate-800 truncate group-hover:text-orange-600 transition-colors drop-shadow-sm">
            {displayTitle}
          </p>
          <ChevronRight
            size={16}
            className="text-slate-400 group-hover:text-orange-500 group-hover:translate-x-1 transition-all shrink-0"
          />
        </div>
      </Link>
    </div>
  );
}
