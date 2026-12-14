'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Sun,
  CloudRain,
  AlertTriangle,
  Sparkles,
  GraduationCap,
  CalendarHeart,
  ChevronRight,
  X,
  Thermometer,
  Droplets,
  MessageCircleHeart,
} from 'lucide-react';
import {
  BuddyMessage,
  HKWeatherSnapshot,
  fetchHKWeatherSnapshot,
  buildSmartBuddyMessages,
} from '@/lib/buddy-intelligence';

/**
 * 獨立 Hook：若官網已有現成 Buddy 外觀組件，直接引入此 Hook 即可獲得智能話語與天氣資料
 */
export function useSmartBuddy(customAnnouncement?: string | null) {
  const [weather, setWeather] = useState<HKWeatherSnapshot | null>(null);
  const [messages, setMessages] = useState<BuddyMessage[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let mounted = true;
    // 先以本地時段/節假日秒出首屏問候，避免等待網路造成空白
    setMessages(buildSmartBuddyMessages(null, customAnnouncement));

    fetchHKWeatherSnapshot().then((snap) => {
      if (!mounted) return;
      if (snap) {
        setWeather(snap);
        setMessages(buildSmartBuddyMessages(snap, customAnnouncement));
        setActiveIndex(0);
      }
    });

    return () => {
      mounted = false;
    };
  }, [customAnnouncement]);

  const nextMessage = useCallback(() => {
    setActiveIndex((prev) => (messages.length > 0 ? (prev + 1) % messages.length : 0));
  }, [messages.length]);

  return {
    weather,
    messages,
    currentMessage: messages[activeIndex] || null,
    activeIndex,
    totalMessages: messages.length,
    nextMessage,
  };
}

interface SmartBuddyProps {
  /** 可選：從後台 Firestore 傳入臨時置頂關懷公告 */
  customAnnouncement?: string | null;
  /** 點擊「預約諮詢」時的回呼或預設跳轉連結 */
  consultHref?: string;
}

export default function SmartBuddy({
  customAnnouncement = null,
  consultHref = '#contact',
}: SmartBuddyProps) {
  const { weather, currentMessage, activeIndex, totalMessages, nextMessage } =
    useSmartBuddy(customAnnouncement);

  const [isOpen, setIsOpen] = useState(false);
  const [showForecast, setShowForecast] = useState(false);
  const hasTriggeredScrollCare = useRef(false);

  // 1. 進站後柔和延遲 1.2 秒彈出關懷（若當次瀏覽未手動關閉）
  useEffect(() => {
    try {
      const muted = sessionStorage.getItem('pl_buddy_minimized') === '1';
      if (muted) return;
    } catch {
      // ignore
    }
    const timer = setTimeout(() => setIsOpen(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  // 2. 瀏覽行為感知：每 18 秒自動輪播下一則貼心提醒
  useEffect(() => {
    if (!isOpen || totalMessages <= 1 || showForecast) return;
    const interval = setInterval(() => {
      nextMessage();
    }, 18000);
    return () => clearInterval(interval);
  }, [isOpen, totalMessages, showForecast, nextMessage]);

  // 3. 捲動深度感知：當訪客往下瀏覽至房源列表區 (>500px) 時，自動切換一次生活/天氣貼士
  useEffect(() => {
    const onScroll = () => {
      if (!hasTriggeredScrollCare.current && window.scrollY > 500 && totalMessages > 1) {
        hasTriggeredScrollCare.current = true;
        nextMessage();
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [totalMessages, nextMessage]);

  const handleMinimize = () => {
    setIsOpen(false);
    setShowForecast(false);
    try {
      sessionStorage.setItem('pl_buddy_minimized', '1');
    } catch {
      // ignore
    }
  };

  const handleExpand = () => {
    setIsOpen(true);
    try {
      sessionStorage.removeItem('pl_buddy_minimized');
    } catch {
      // ignore
    }
  };

  const renderCategoryIcon = (category?: string) => {
    switch (category) {
      case 'warning':
        return <AlertTriangle size={15} className="text-rose-500 shrink-0" />;
      case 'weather':
        return <CloudRain size={15} className="text-sky-500 shrink-0" />;
      case 'holiday':
        return <CalendarHeart size={15} className="text-orange-500 shrink-0" />;
      case 'school':
        return <GraduationCap size={15} className="text-emerald-600 shrink-0" />;
      default:
        return <Sun size={15} className="text-amber-500 shrink-0" />;
    }
  };

  if (!currentMessage) return null;

  const isUrgentWarning = currentMessage.category === 'warning';

  return (
    <div className="fixed bottom-5 left-5 z-40 max-w-[340px] sm:max-w-[370px] font-sans select-none print:hidden">
      {/* 展開狀態：智能關懷氣泡卡片 */}
      {isOpen && (
        <div
          className={`mb-3 rounded-2xl border shadow-xl backdrop-blur-md transition-all duration-300 p-4 ${
            isUrgentWarning
              ? 'bg-rose-50/95 border-rose-200 text-slate-900'
              : 'bg-white/95 border-orange-100 text-slate-800'
          }`}
        >
          {/* 頂部狀態列：分類標籤 + 即時香港氣溫濕度 + 關閉鈕 */}
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {renderCategoryIcon(currentMessage.category)}
              <span
                className={`text-xs font-extrabold truncate ${
                  isUrgentWarning ? 'text-rose-600' : 'text-orange-600'
                }`}
              >
                {currentMessage.badge}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {weather?.temp !== null && weather?.temp !== undefined && (
                <button
                  type="button"
                  onClick={() => setShowForecast((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-50 hover:bg-orange-100 text-[11px] font-bold text-slate-700 border border-orange-200/70 transition cursor-pointer"
                  title="點擊查看未來 3 日香港天氣預報"
                >
                  <Thermometer size={11} className="text-orange-500" />
                  {weather.temp}°C
                  {weather.humidity !== null && (
                    <>
                      <Droplets size={10} className="text-sky-500 ml-0.5" />
                      {weather.humidity}%
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleMinimize}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                aria-label="收合 Buddy 提醒"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* 關懷主文案 */}
          <p className="text-[13px] leading-relaxed text-slate-700 font-medium">
            {currentMessage.text}
          </p>

          {/* 可展開：未來 3 日香港天氣預報小抽屜 */}
          {showForecast && weather && weather.forecasts.length > 0 && (
            <div className="mt-3 pt-2.5 border-t border-orange-100 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-500 flex items-center justify-between">
                <span>香港未來 3 日天氣預報（天文台）</span>
                <span>降雨概率</span>
              </div>
              {weather.forecasts.map((f) => (
                <div
                  key={f.dateStr}
                  className="flex items-center justify-between text-xs bg-slate-50 rounded-lg px-2.5 py-1.5"
                >
                  <div className="min-w-0 pr-2">
                    <span className="font-bold text-slate-800">
                      {f.dateStr} {f.week}
                    </span>
                    <span className="ml-2 text-slate-600 font-mono">
                      {f.minTemp}–{f.maxTemp}°C
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      f.psr === '高' || f.psr === '中高'
                        ? 'bg-sky-100 text-sky-700'
                        : 'bg-slate-200/70 text-slate-600'
                    }`}
                  >
                    {f.psr}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* 底部互動列：切換下一句貼士 + 預約諮詢 CTA */}
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={nextMessage}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-orange-600 transition cursor-pointer"
            >
              <Sparkles size={12} className="text-orange-500" />
              換一句貼心提醒 ({activeIndex + 1}/{totalMessages})
            </button>

            <a
              href={currentMessage.ctaHref || consultHref}
              className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-extrabold shadow-xs transition"
            >
              {currentMessage.ctaText || '預約諮詢'}
              <ChevronRight size={12} />
            </a>
          </div>
        </div>
      )}

      {/* 左下角常駐 Buddy 膠囊頭像按鈕（避開右下角既有按鈕） */}
      <button
        type="button"
        onClick={() => (isOpen ? handleMinimize() : handleExpand())}
        className="group flex items-center gap-2.5 pl-2 pr-3.5 py-2 rounded-full bg-white hover:bg-orange-50 border border-orange-200 shadow-lg transition-all active:scale-95 cursor-pointer"
      >
        <div className="relative w-9 h-9 rounded-full bg-gradient-to-tr from-orange-500 to-amber-400 text-white flex items-center justify-center shadow-xs">
          <MessageCircleHeart size={19} />
          {/* 在線呼吸綠點（若有惡劣天氣警告則轉為紅點提示） */}
          <span
            className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
              isUrgentWarning ? 'bg-rose-500 animate-ping' : 'bg-emerald-500'
            }`}
          />
        </div>
        <div className="text-left">
          <div className="text-xs font-black text-slate-800 flex items-center gap-1">
            佳寓小管家 Buddy
          </div>
          <div className="text-[10px] font-semibold text-slate-500">
            {weather?.temp !== null && weather?.temp !== undefined
              ? `香港 ${weather.temp}°C · 點擊睇生活貼士`
              : '貼心天氣與生活提醒'}
          </div>
        </div>
      </button>
    </div>
  );
}
