'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Sparkles, X, Gift, ArrowRight } from 'lucide-react';

const HK_TZ = 'Asia/Hong_Kong';
// 2027 農曆正月初一為 2027-02-06；新年後 30 天為 2027-03-08
const CNY_2027_START_ISO = '2027-02-06';
const CNY_2027_RESTORE_AFTER_DAYS = 30;
const DISMISS_STORAGE_KEY = 'pl_buddy_ny2027_dismissed';

function getHKDateIso(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: HK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function diffCalendarDays(targetIso: string, todayIso: string): number {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [cy, cm, cd] = todayIso.split('-').map(Number);
  return Math.round((Date.UTC(cy, cm - 1, cd) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
}

/**
 * 判斷是否處於 2027 元旦及農曆新年後 30 天內：
 * - 2026-12-30 起啟用（提前迎接 2027）
 * - 2027-02-06 起算第 30 天（2027-03-08）後自動還原
 */
export function isWithin2027NewYearWindow(now = new Date()): boolean {
  const todayIso = getHKDateIso(now);
  if (todayIso < '2026-12-30') return false;
  const daysSinceCny = diffCalendarDays(CNY_2027_START_ISO, todayIso);
  return daysSinceCny <= CNY_2027_RESTORE_AFTER_DAYS;
}

const NEW_YEAR_GREETINGS = [
  {
    badge: '2027 Happy New Year',
    title: '元旦快樂！Buddy 祝您 2027 萬事勝意',
    desc: '2027 學年直營房源現已開放搶先預訂，早鳥鎖房享專屬禮遇。',
    ctaText: '查詢 2027 房源優惠',
    ctaHref: '/properties',
  },
  {
    badge: '佳寓新年暖心守護',
    title: '2027 新年新氣象，拎包入住星級家',
    desc: '官方直營零中介費、雙語正規許用協議、專屬管家全程跟進。',
    ctaText: '召喚 Buddy 選房',
    action: 'open-buddy' as const,
  },
];

export default function BuddyProactiveCare() {
  const pathname = usePathname() || '/';
  const [visible, setVisible] = useState(false);
  const [msgIndex, setMsgIndex] = useState(0);

  const isFestiveActive = isWithin2027NewYearWindow();
  const isQuietRoute =
    pathname.startsWith('/tenant-portal/dashboard') ||
    pathname.startsWith('/sign') ||
    pathname.startsWith('/sales-sign');

  useEffect(() => {
    if (!isFestiveActive || isQuietRoute) {
      setVisible(false);
      return;
    }

    let dismissed = false;
    try {
      dismissed = window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1';
    } catch {
      // Serverless / 隱私模式儲存受限時安全降級
    }
    if (dismissed) return;

    const showTimer = window.setTimeout(() => setVisible(true), 1200);
    return () => window.clearTimeout(showTimer);
  }, [isFestiveActive, isQuietRoute]);

  useEffect(() => {
    if (!visible) return;
    const rotateTimer = window.setInterval(() => {
      setMsgIndex((prev) => (prev + 1) % NEW_YEAR_GREETINGS.length);
    }, 9000);
    return () => window.clearInterval(rotateTimer);
  }, [visible]);

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    setVisible(false);
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleOpenBuddy = () => {
    window.dispatchEvent(
      new CustomEvent('pl:open-buddy-assistant', {
        detail: {
          presetPrompt:
            '你好 Buddy！祝你 2027 新年快樂，我想了解最新可預訂的香港公寓房源。',
        },
      })
    );
    document.querySelector<HTMLButtonElement>('[data-buddy-trigger="true"]')?.click();
    setVisible(false);
  };

  if (!visible || !isFestiveActive || isQuietRoute) return null;

  const currentMsg = NEW_YEAR_GREETINGS[msgIndex];

  return (
    <div
      className="fixed bottom-[108px] right-4 sm:right-6 z-40 max-w-[310px] sm:max-w-[340px] animate-in fade-in slide-in-from-bottom-4 duration-300 print:hidden"
      role="status"
      aria-live="polite"
    >
      <div className="relative rounded-2xl bg-gradient-to-br from-rose-600 via-red-600 to-amber-500 p-[2px] shadow-2xl shadow-rose-600/25">
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="關閉新年祝福提示"
          className="absolute -top-2.5 -right-2.5 z-10 w-6 h-6 rounded-full bg-slate-900 text-white hover:bg-slate-700 flex items-center justify-center shadow-md transition cursor-pointer"
        >
          <X size={13} />
        </button>

        <div className="bg-white/95 backdrop-blur-md rounded-[14px] p-3.5 sm:p-4">
          <div className="flex items-center gap-2.5 mb-2">
            <div className="relative shrink-0">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-red-600 via-rose-500 to-amber-500 flex items-center justify-center text-white shadow-md border-2 border-amber-200">
                <span className="text-lg font-black leading-none select-none">福</span>
              </div>
              <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-full bg-amber-400 text-red-950 text-[9px] font-black tracking-tighter shadow-sm border border-white">
                2027
              </span>
            </div>

            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black">
                <Sparkles size={10} className="text-amber-500" />
                {currentMsg.badge}
              </span>
              <h4 className="text-xs sm:text-[13px] font-black text-slate-900 mt-1 leading-snug">
                {currentMsg.title}
              </h4>
            </div>
          </div>

          <p className="text-[11px] sm:text-xs text-slate-600 font-medium leading-relaxed mb-3">
            {currentMsg.desc}
          </p>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-rose-100/80">
            <span className="text-[10px] font-bold text-amber-700 flex items-center gap-1">
              <Gift size={12} className="text-rose-500" /> 佳寓 Buddy 賀歲版
            </span>

            {currentMsg.ctaHref ? (
              <a
                href={currentMsg.ctaHref}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 hover:from-rose-700 hover:to-amber-600 text-white text-[11px] font-black shadow-sm transition active:scale-95"
              >
                {currentMsg.ctaText}
                <ArrowRight size={12} />
              </a>
            ) : (
              <button
                type="button"
                onClick={handleOpenBuddy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 hover:from-rose-700 hover:to-amber-600 text-white text-[11px] font-black shadow-sm transition active:scale-95 cursor-pointer"
              >
                {currentMsg.ctaText}
                <ArrowRight size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="absolute -bottom-1.5 right-7 w-3 h-3 bg-amber-500 rotate-45" />
      </div>
    </div>
  );
}
