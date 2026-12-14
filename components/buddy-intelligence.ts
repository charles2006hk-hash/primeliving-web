'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  Sun,
  CloudRain,
  AlertTriangle,
  Sparkles,
  GraduationCap,
  CalendarHeart,
  X,
  Thermometer,
  Droplets,
  Compass,
} from 'lucide-react';
import {
  BuddyMessage,
  HKWeatherSnapshot,
  fetchHKWeatherSnapshot,
  buildSmartBuddyMessages,
} from '@/lib/buddy-intelligence';

interface BuddyContextEventDetail {
  section: string;
  message: string;
}

export default function BuddyProactiveCare() {
  const pathname = usePathname();
  const isHomePage = pathname === '/';

  const [weather, setWeather] = useState<HKWeatherSnapshot | null>(null);
  const [messages, setMessages] = useState<BuddyMessage[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  // 接收首頁捲動區塊觸發的即時關心話語（顯示 14 秒後恢復常規天氣/節日輪播）
  const [contextOverride, setContextOverride] = useState<BuddyMessage | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [showForecast, setShowForecast] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const overrideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 1. 初始化本地時段/節假日問候，並拉取香港天文台 (HKO) 即時與未來 3 日預報
  useEffect(() => {
    let mounted = true;
    const initialList = buildSmartBuddyMessages(null);
    setMessages(initialList);

    fetchHKWeatherSnapshot().then((snap) => {
      if (!mounted || !snap) return;
      setWeather(snap);
      setMessages(buildSmartBuddyMessages(snap));
      setActiveIndex(0);
    });

    return () => {
      mounted = false;
    };
  }, []);

  // 2. 控制自動彈出時機：首頁延遲 1.5 秒柔和彈出；內頁僅在有天文台惡劣天氣警告時彈出
  useEffect(() => {
    const hasUrgentWarning = messages.some((m) => m.category === 'warning');
    if (!isHomePage && !hasUrgentWarning) {
      setIsOpen(false);
      return;
    }

    try {
      const muted = sessionStorage.getItem('pl_buddy_care_muted') === '1';
      if (muted && !hasUrgentWarning) return;
    } catch {
      // 忽略隱私模式讀取限制
    }

    const timer = setTimeout(() => setIsOpen(true), 1500);
    return () => clearTimeout(timer);
  }, [isHomePage, messages]);

  const nextMessage = useCallback(() => {
    setContextOverride(null);
    setActiveIndex((prev) => (messages.length > 0 ? (prev + 1) % messages.length : 0));
  }, [messages.length]);

  // 3. 常規輪播：每 18 秒自動切換下一則天氣／假期／開學貼士
  useEffect(() => {
    if (!isOpen || messages.length <= 1 || showForecast || contextOverride) return;
    const interval = setInterval(nextMessage, 18000);
    return () => clearInterval(interval);
  }, [isOpen, messages.length, showForecast, contextOverride, nextMessage]);

  // 4. 監聽首頁 app/page.tsx 發出的區塊瀏覽事件 (pl-buddy-context)
  useEffect(() => {
    const handleContext = (e: Event) => {
      const custom = e as CustomEvent<BuddyContextEventDetail>;
      if (!custom.detail?.message) return;

      const ctxMsg: BuddyMessage = {
        id: `ctx-${custom.detail.section}-${Date.now()}`,
        category: 'browsing',
        priority: 0,
        badge: '貼心瀏覽導覽',
        text: custom.detail.message,
      };

      setContextOverride(ctxMsg);

      // 若訪客未手動關閉氣泡，滑動到重點區塊時自動展開關心
      try {
        if (sessionStorage.getItem('pl_buddy_care_muted') !== '1') {
          setIsOpen(true);
        }
      } catch {
        setIsOpen(true);
      }

      if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
      overrideTimerRef.current = setTimeout(() => {
        setContextOverride(null);
      }, 14000);
    };

    window.addEventListener('pl-buddy-context', handleContext);
    return () => {
      window.removeEventListener('pl-buddy-context', handleContext);
      if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
    };
  }, []);

  // 5. 自動避讓機制：當訪客點擊右下角原有的 BuddyAIAssistant 按鈕開啟聊天窗時，自動收合本氣泡
  useEffect(() => {
    const handleGlobalPointerDown = (e: PointerEvent) => {
      if (!isOpen) return;
      if (containerRef.current && containerRef.current.contains(e.target as Node)) {
        return; // 點擊本氣泡內部不收合
      }
      const nearBottomRight =
        e.clientX > window.innerWidth - 130 && e.clientY > window.innerHeight - 130;
      if (nearBottomRight) {
        setIsOpen(false);
        setShowForecast(false);
      }
    };

    window.addEventListener('pointerdown', handleGlobalPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', handleGlobalPointerDown);
  }, [isOpen]);

  const handleClose = () => {
    setIsOpen(false);
    setShowForecast(false);
    try {
      sessionStorage.setItem('pl_buddy_care_muted', '1');
    } catch {
      // ignore
    }
  };

  const handleReopen = () => {
    setIsOpen(true);
    try {
      sessionStorage.removeItem('pl_buddy_care_muted');
    } catch {
      // ignore
    }
  };

  const displayMsg = contextOverride || messages[activeIndex] || null;
  if (!displayMsg) return null;

  // 非首頁且無緊急天氣警告時完全不渲染，保持內頁清爽
  const isUrgentWarning = displayMsg.category === 'warning';
  if (!isHomePage && !isUrgentWarning) return null;

  const renderIcon = (cat: BuddyMessage['category']) => {
    switch (cat) {
      case 'warning':
        return <AlertTriangle size={14} className="text-rose-500 shrink-0" />;
      case 'weather':
        return <CloudRain size={14} className="text-sky-500 shrink-0" />;
      case 'holiday':
        return <CalendarHeart size={14} className="text-orange-500 shrink-0" />;
      case 'school':
        return <GraduationCap size={14} className="text-emerald-600 shrink-0" />;
      case 'browsing':
        return <Compass size={14} className="text-orange-500 shrink-0" />;
      default:
        return <Sun size={14} className="text-amber-500 shrink-0" />;
    }
  };

  return (
    <div
      ref={containerRef}
      // ★ 固定於右下角 BuddyAIAssistant 頭像正上方 (bottom-24)，完全避開左下角 RecentBookingsToast
      className="fixed bottom-24 right-4 sm:right-6 z-40 flex flex-col items-end pointer-events-none select-none print:hidden"
    >
      {isOpen ? (
        <div
          className={`pointer-events-auto relative w-[300px] sm:w-[340px] rounded-2xl border p-3.5 shadow-xl backdrop-blur-md transition-all duration-300 animate-in fade-in slide-in-from-bottom-2 ${
            isUrgentWarning
              ? 'bg-rose-50/95 border-rose-200 text-slate-900'
              : 'bg-white/95 border-orange-200/80 text-slate-800'
          }`}
        >
          {/* 頂部列：情境標籤 + 香港即時溫濕度膠囊（點擊展開未來 3 日預報） + 關閉鈕 */}
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {renderIcon(displayMsg.category)}
              <span
                className={`text-xs font-black truncate ${
                  isUrgentWarning ? 'text-rose-600' : 'text-orange-600'
                }`}
              >
                {displayMsg.badge}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {weather?.temp !== null && weather?.temp !== undefined && (
                <button
                  type="button"
                  onClick={() => setShowForecast((p) => !p)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-50 hover:bg-orange-100 text-[11px] font-bold text-slate-700 border border-orange-200/70 transition cursor-pointer"
                  title="查看香港未來 3 日天氣與降雨預報"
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
                onClick={handleClose}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                aria-label="收合貼心提醒"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {/* 關懷主文案 */}
          <p className="text-[12.5px] leading-relaxed text-slate-700 font-medium">
            {displayMsg.text}
          </p>

          {/* 展開抽屜：香港天文台未來 3 日天氣與降雨概率 */}
          {showForecast && weather && weather.forecasts.length > 0 && (
            <div className="mt-2.5 pt-2 border-t border-orange-100 space-y-1.5">
              <div className="text-[10.5px] font-bold text-slate-500 flex items-center justify-between">
                <span>香港未來 3 日預報（天文台）</span>
                <span>降雨概率</span>
              </div>
              {weather.forecasts.map((f) => (
                <div
                  key={f.dateStr}
                  className="flex items-center justify-between text-[11.5px] bg-slate-50 rounded-lg px-2.5 py-1"
                >
                  <div className="truncate pr-2">
                    <span className="font-bold text-slate-800">
                      {f.dateStr} {f.week}
                    </span>
                    <span className="ml-1.5 text-slate-600 font-mono">
                      {f.minTemp}–{f.maxTemp}°C
                    </span>
                  </div>
                  <span
                    className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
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

          {/* 底部切換列 */}
          <div className="mt-2.5 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={nextMessage}
              className="inline-flex items-center gap-1 font-bold text-slate-500 hover:text-orange-600 transition cursor-pointer"
            >
              <Sparkles size={11} className="text-orange-500" />
              換一句提醒 ({activeIndex + 1}/{messages.length})
            </button>

            <span className="text-[10.5px] font-bold text-slate-400">
              點擊下方 Buddy 可對話 👇
            </span>
          </div>

          {/* 指向右下角 BuddyAIAssistant 頭像的對話框小尖角 */}
          <div
            className={`absolute -bottom-2 right-6 w-3.5 h-3.5 rotate-45 border-r border-b ${
              isUrgentWarning
                ? 'bg-rose-50 border-rose-200'
                : 'bg-white border-orange-200/80'
            }`}
          />
        </div>
      ) : (
        /* 收合後僅保留極輕量天氣小膠囊於 Buddy 頭像上方，隨時可點開查看天氣與生活貼士 */
        <button
          type="button"
          onClick={handleReopen}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 hover:bg-orange-50 border border-orange-200 shadow-md text-[11px] font-extrabold text-slate-700 backdrop-blur-sm transition cursor-pointer"
        >
          {renderIcon(displayMsg.category)}
          <span>
            {weather?.temp !== null && weather?.temp !== undefined
              ? `香港 ${weather.temp}°C · 生活貼士`
              : 'Buddy 貼心提醒'}
          </span>
        </button>
      )}
    </div>
  );
}
