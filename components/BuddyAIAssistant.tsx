'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  Send,
  X,
  Sparkles,
  Home,
  MessageCircle,
  Sun,
  CloudRain,
  AlertTriangle,
  CalendarHeart,
  GraduationCap,
  Compass,
  Thermometer,
  Droplets,
} from 'lucide-react';
import {
  BuddyCareCategory,
  BuddyCareMessage,
  HKWeatherSnapshot,
  getHKDateParts,
  fetchHKWeatherSnapshot,
  buildBuddyCareQueue,
  generateBuddySmartReply,
} from '@/lib/buddy-intelligence';

export type BuddyExpression = 'default' | 'curious' | 'thinking' | 'celebration' | 'confused';
export type BuddyCostume = 'default' | 'new_year' | 'halloween' | 'christmas';

// 若暫時不轉 WebP，將下方副檔名改為 .jpeg 即可直接使用
const BUDDY_ASSETS: Record<BuddyExpression | Exclude<BuddyCostume, 'default'>, string> = {
  default: '/buddy/buddy-default.webp',
  curious: '/buddy/buddy-curious.webp',
  thinking: '/buddy/buddy-thinking.webp',
  celebration: '/buddy/buddy-celebration.webp',
  confused: '/buddy/buddy-confused.webp',
  new_year: '/buddy/buddy-new-year.webp',
  halloween: '/buddy/buddy-halloween.webp',
  christmas: '/buddy/buddy-christmas.webp',
};

const MOTION_CLASS: Record<BuddyExpression, string> = {
  default: 'animate-buddy-idle',
  curious: 'animate-buddy-curious',
  thinking: 'animate-pulse',
  celebration: 'animate-bounce',
  confused: 'animate-buddy-confused',
};

interface PageContext {
  bubbleText: string;
  quickPrompts: string[];
  compact?: boolean;
}

const getPageContext = (pathname: string): PageContext => {
  if (pathname.startsWith('/properties')) {
    return {
      bubbleText: '挑房有疑問？跟我說預算和學校，幫你篩選 🏠',
      quickPrompts: ['近中大/教大有房嗎？', '租金包含水電網嗎？', '未來幾日香港天氣？'],
    };
  }
  if (pathname.startsWith('/encyclopedia')) {
    return {
      bubbleText: '對這個屋苑的交通或周邊有疑問嗎？問我喔 🚇',
      quickPrompts: ['推薦近大學的房源', '租金包含水電網嗎？', '如何預約看房？'],
    };
  }
  if (pathname.startsWith('/guides')) {
    return {
      bubbleText: '看攻略累了嗎？直接問我租房流程最快 ✨',
      quickPrompts: ['押金怎麼計算？', '如何預約看房？', '離港放假房間注意咩？'],
    };
  }
  if (pathname.startsWith('/tenant-portal')) {
    return {
      bubbleText: '租客專區小管家在這！查帳單或報修都可以找我 📋',
      quickPrompts: ['如何查看帳單或報修？', '未來幾日香港天氣？', '離港放假房間注意咩？'],
    };
  }
  if (
    pathname.startsWith('/pay') ||
    pathname.startsWith('/payment-status') ||
    pathname.startsWith('/sales-pay')
  ) {
    return {
      bubbleText: '付款遇到問題嗎？點我協助處理 💳',
      quickPrompts: ['付款與預約客服', '押金怎麼計算？'],
      compact: true,
    };
  }
  return {
    bubbleText: '嗨！我是 Buddy，想找香港哪一區的理想家呢？🧡',
    quickPrompts: ['未來幾日香港天氣？', '推薦近大學的房源', '租金包含水電網嗎？', '離港放假房間注意咩？'],
  };
};

const SETTINGS_CACHE_KEY = 'pl_buddy_settings_v1';
const SETTINGS_TTL_MS = 15 * 60 * 1000; // 15 分鐘快取，取代全站持續 onSnapshot 長連線

export default function BuddyAIAssistant() {
  const pathname = usePathname() || '/';
  const isHomePage = pathname === '/';
  const pageContext = useMemo(() => getPageContext(pathname), [pathname]);

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<BuddyExpression>('default');
  const [costume, setCostume] = useState<BuddyCostume>('default');
  const [customAnnouncement, setCustomAnnouncement] = useState<string | null>(null);

  // 智能天氣與主動關懷狀態
  const [weather, setWeather] = useState<HKWeatherSnapshot | null>(null);
  const [careQueue, setCareQueue] = useState<BuddyCareMessage[]>([]);
  const [careIdx, setCareIdx] = useState(0);
  const [browsingOverride, setBrowsingOverride] = useState<BuddyCareMessage | null>(null);
  const [showAutoBubble, setShowAutoBubble] = useState(false);
  const [showForecast, setShowForecast] = useState(false);

  const [messages, setMessages] = useState<{ sender: 'user' | 'buddy'; text: string }[]>([
    {
      sender: 'buddy',
      text: '哈囉！歡迎來到 Prime Living 佳寓 🧡 我是你的專屬小管家 Buddy，除了幫你挑香港好房，也會隨時提醒你香港天氣與生活大小事喔！',
    },
  ]);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const hasInjectedSmartWelcome = useRef(false);
  const scrollMilestones = useRef<{ mid: boolean; deep: boolean }>({ mid: false, deep: false });
  const overrideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ==========================================================================
  // 1. 節慶自動換裝（鎖定香港時區）+ Firestore settings/general 快取讀取
  // ==========================================================================
  useEffect(() => {
    const detectHKCostume = (): BuddyCostume => {
      const { month: m, day: d } = getHKDateParts();
      if (m === 12 && d >= 10 && d <= 28) return 'christmas';
      if (m === 10 && d >= 24 && d <= 31) return 'halloween';
      if ((m === 1 && d >= 22) || (m === 2 && d <= 20)) return 'new_year';
      return 'default';
    };

    setCostume(detectHKCostume());

    async function loadPublicBuddySettings() {
      if (!db) return;
      try {
        const cached = sessionStorage.getItem(SETTINGS_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Date.now() - parsed.ts < SETTINGS_TTL_MS) {
            if (parsed.costume) setCostume(parsed.costume);
            if (parsed.announcement) setCustomAnnouncement(parsed.announcement);
            return;
          }
        }
      } catch {
        // ignore storage error
      }

      try {
        const snap = await getDoc(doc(db, 'settings', 'general'));
        if (snap.exists()) {
          const data = snap.data();
          const override = data?.buddyCostumeOverride as BuddyCostume | undefined;
          const validCostume =
            override && ['default', 'new_year', 'halloween', 'christmas'].includes(override)
              ? override
              : undefined;
          const announcement =
            typeof data?.buddyAnnouncement === 'string' ? data.buddyAnnouncement : null;

          if (validCostume) setCostume(validCostume);
          if (announcement) setCustomAnnouncement(announcement);

          try {
            sessionStorage.setItem(
              SETTINGS_CACHE_KEY,
              JSON.stringify({ ts: Date.now(), costume: validCostume, announcement })
            );
          } catch {
            // ignore
          }
        }
      } catch {
        // 若 Firestore Rules 限制未登入讀取 settings/general，安靜退回本地節慶判斷
      }
    }

    loadPublicBuddySettings();
  }, []);

  // ==========================================================================
  // 2. 初始化時段/節假日/學期關懷隊列 + 非同步載入香港天文台 (HKO) 數據
  // ==========================================================================
  useEffect(() => {
    let mounted = true;
    // 首屏先以本地香港時間秒出問候與節假日提醒
    const initialQueue = buildBuddyCareQueue(null, customAnnouncement);
    setCareQueue(initialQueue);

    fetchHKWeatherSnapshot().then((snap) => {
      if (!mounted || !snap) return;
      setWeather(snap);
      const enrichedQueue = buildBuddyCareQueue(snap, customAnnouncement);
      setCareQueue(enrichedQueue);
      setCareIdx(0);

      // 首次開啟對話框的頂部智能問候同步注入即時天氣/節日貼士（僅注入一次）
      if (!hasInjectedSmartWelcome.current && enrichedQueue.length > 0) {
        hasInjectedSmartWelcome.current = true;
        const topTip = enrichedQueue[0];
        setMessages((prev) =>
          prev.length === 1
            ? [...prev, { sender: 'buddy', text: `【${topTip.badge}】${topTip.text}` }]
            : prev
        );
      }
    });

    return () => {
      mounted = false;
    };
  }, [customAnnouncement]);

  // ==========================================================================
  // 3. 路由與首頁自動關懷氣泡觸發邏輯
  // ==========================================================================
  useEffect(() => {
    if (isOpen || pageContext.compact) {
      setShowAutoBubble(false);
      return;
    }

    const hasWarning = careQueue.some((m) => m.category === 'warning');
    let isMuted = false;
    try {
      isMuted = sessionStorage.getItem('pl_buddy_bubble_muted') === '1';
    } catch {
      // ignore
    }

    if (isMuted && !hasWarning) return;

    const topExpr = isHomePage && careQueue[0]?.expression ? careQueue[0].expression : 'curious';
    setStatus(topExpr);

    const openTimer = setTimeout(() => setShowAutoBubble(true), isHomePage ? 1000 : 300);
    const resetExprTimer = setTimeout(() => setStatus('default'), 2200);

    // 非首頁維持清爽：5.5 秒後自動淡出；首頁則保留智能關懷卡供瀏覽期間輪播（用戶可隨時點 X 關閉）
    const autoHideTimer = !isHomePage && !hasWarning
      ? setTimeout(() => setShowAutoBubble(false), 5500)
      : null;

    return () => {
      clearTimeout(openTimer);
      clearTimeout(resetExprTimer);
      if (autoHideTimer) clearTimeout(autoHideTimer);
    };
  }, [pathname, isOpen, isHomePage, pageContext.compact, careQueue]);

  // 首頁關懷語句溫和輪播（每 16 秒切換天氣 / 假期 / 學期 / 時段問候）
  const nextCareMessage = useCallback(() => {
    setBrowsingOverride(null);
    setCareIdx((prev) => {
      if (careQueue.length === 0) return 0;
      const next = (prev + 1) % careQueue.length;
      const nextExpr = careQueue[next]?.expression || 'curious';
      setStatus(nextExpr);
      setTimeout(() => setStatus('default'), 1800);
      return next;
    });
  }, [careQueue]);

  useEffect(() => {
    if (!isHomePage || !showAutoBubble || isOpen || showForecast || browsingOverride || careQueue.length <= 1) {
      return;
    }
    const timer = setInterval(nextCareMessage, 16000);
    return () => clearInterval(timer);
  }, [isHomePage, showAutoBubble, isOpen, showForecast, browsingOverride, careQueue.length, nextCareMessage]);

  // ==========================================================================
  // 4. 首頁瀏覽行為感知（內建捲動深度偵測 + 支援 page.tsx CustomEvent 連動）
  // ==========================================================================
  const triggerBrowsingCare = useCallback((badge: string, text: string) => {
    let isMuted = false;
    try {
      isMuted = sessionStorage.getItem('pl_buddy_bubble_muted') === '1';
    } catch {
      // ignore
    }
    if (isMuted) return;

    setBrowsingOverride({
      id: `browse-${Date.now()}`,
      category: 'browsing',
      priority: 0,
      badge,
      text,
      expression: 'curious',
    });
    setShowAutoBubble(true);
    setStatus('curious');
    setTimeout(() => setStatus('default'), 1800);

    if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
    overrideTimerRef.current = setTimeout(() => {
      setBrowsingOverride(null);
    }, 12000);
  }, []);

  useEffect(() => {
    if (!isHomePage) return;

    // A) 接收 page.tsx 發出的精準區塊事件 (如有部署)
    const onCustomContext = (e: Event) => {
      const detail = (e as CustomEvent<{ section: string; message: string }>).detail;
      if (detail?.message) {
        triggerBrowsingCare('貼心瀏覽導覽', detail.message);
      }
    };

    // B) 內建捲動深度感知（即使 page.tsx 未改動亦能自動感知瀏覽進度）
    const onScroll = () => {
      if (isOpen) return;
      const y = window.scrollY;
      if (!scrollMilestones.current.mid && y > 520 && y < 1100) {
        scrollMilestones.current.mid = true;
        triggerBrowsingCare(
          '生活圈選區貼士',
          '睇緊大學同通勤生活圈？大圍、沙田同大埔搭東鐵返學超方便，出門實地睇樓前記得睇埋我上面嘅香港天氣提醒呀 🚇'
        );
      } else if (!scrollMilestones.current.deep && y >= 1250) {
        scrollMilestones.current.deep = true;
        triggerBrowsingCare(
          '拎包入住貼士',
          '佳寓直營房源全部包傢俬 Wi-Fi 同每週公共清潔！見到心水盤源如果滿租，點卡片登記候補管家會優先幫你留位 🏠'
        );
      }
    };

    window.addEventListener('pl-buddy-context', onCustomContext);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('pl-buddy-context', onCustomContext);
      window.removeEventListener('scroll', onScroll);
      if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
    };
  }, [isHomePage, isOpen, triggerBrowsingCare]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const currentAvatar =
    status === 'default' && costume !== 'default'
      ? BUDDY_ASSETS[costume]
      : BUDDY_ASSETS[status];

  const handleDismissBubble = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowAutoBubble(false);
    setShowForecast(false);
    try {
      sessionStorage.setItem('pl_buddy_bubble_muted', '1');
    } catch {
      // ignore
    }
  };

  const sendMessage = async (textToSend: string) => {
    const userText = textToSend.trim();
    if (!userText) return;

    setMessages((prev) => [...prev, { sender: 'user', text: userText }]);
    setInput('');
    setStatus('thinking');

    try {
      await new Promise((res) => setTimeout(res, 550));
      const { reply, expression } = generateBuddySmartReply(userText, pathname, weather);
      setStatus(expression);
      setMessages((prev) => [...prev, { sender: 'buddy', text: reply }]);
    } catch {
      setStatus('confused');
      setMessages((prev) => [
        ...prev,
        { sender: 'buddy', text: '哎呀，連線稍微卡住了，請稍後再試一次喔！' },
      ]);
    }
  };

  // 當前應顯示的氣泡內容（首頁或有緊急天氣警告時顯示豐富關懷卡，內頁顯示原本簡潔導覽句）
  const activeCare: BuddyCareMessage | null =
    browsingOverride || careQueue[careIdx] || null;
  const showRichCareCard =
    isHomePage || activeCare?.category === 'warning' || Boolean(browsingOverride);

  const renderCategoryIcon = (cat?: BuddyCareCategory) => {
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
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end font-sans print:hidden pointer-events-none">
      {/* ==================================================================== */}
      {/* A. 展開狀態：對話視窗（內建即時香港天氣列 + 未來 3 日預報展開）      */}
      {/* ==================================================================== */}
      {isOpen && (
        <div className="pointer-events-auto mb-3 flex h-[min(510px,75vh)] w-[calc(100vw-2rem)] sm:w-96 flex-col overflow-hidden rounded-3xl border border-orange-200/80 bg-[#FFFDF9]/95 backdrop-blur-xl shadow-2xl shadow-orange-900/15 animate-in fade-in slide-in-from-bottom-4 duration-200">
          {/* Header：Muse 圓形白框頭像 */}
          <div className="flex items-center justify-between bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 px-4 py-3 text-white shrink-0">
            <div className="flex items-center gap-3">
              <div className="relative h-12 w-12 shrink-0">
                <div className="h-full w-full overflow-hidden rounded-full border-2 border-white bg-white shadow-sm">
                  <img
                    src={currentAvatar}
                    alt="Buddy"
                    onClick={() => setStatus('curious')}
                    className={`h-full w-full cursor-pointer object-cover object-top scale-110 ${MOTION_CLASS[status]}`}
                  />
                </div>
                <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-black tracking-wide">Buddy 佳寓小管家</h3>
                  {costume !== 'default' && (
                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold backdrop-blur-sm">
                      節慶限定
                    </span>
                  )}
                </div>
                <p className="flex items-center gap-1 text-[11px] text-orange-50">
                  <Home size={11} />
                  {weather?.temp !== null && weather?.temp !== undefined
                    ? `香港即時 ${weather.temp}°C${weather.humidity !== null ? ` · 濕度 ${weather.humidity}%` : ''}`
                    : 'Prime Living AI Assistant'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-xl p-1.5 text-white/90 transition hover:bg-white/20 cursor-pointer"
              aria-label="關閉視窗"
            >
              <X size={18} />
            </button>
          </div>

          {/* 聊天室頂部香港未來 3 日天氣折疊條（點擊可隨時收合/展開） */}
          {weather && weather.forecasts.length > 0 && (
            <div className="border-b border-orange-100 bg-orange-50/60 px-3.5 py-2 shrink-0">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-700 flex items-center gap-1">
                  <CloudRain size={13} className="text-orange-500" />
                  {weather.activeWarnings.length > 0
                    ? `生效警告：${weather.activeWarnings[0]}`
                    : `香港天氣貼士 · 未來幾日 ${weather.forecasts[0].minTemp}–${weather.forecasts[0].maxTemp}°C`}
                </span>
                <button
                  type="button"
                  onClick={() => setShowForecast((p) => !p)}
                  className="font-black text-orange-600 hover:underline cursor-pointer"
                >
                  {showForecast ? '收起預報' : '未來3日預報'}
                </button>
              </div>
              {showForecast && (
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {weather.forecasts.map((f) => (
                    <div
                      key={f.dateStr}
                      className="rounded-xl bg-white/90 border border-orange-100 px-2 py-1.5 text-center"
                    >
                      <div className="text-[10px] font-bold text-slate-500">
                        {f.dateStr} {f.week.replace('星期', '週')}
                      </div>
                      <div className="text-xs font-black text-slate-800 font-mono">
                        {f.minTemp}–{f.maxTemp}°C
                      </div>
                      <div className="text-[10px] font-bold text-sky-600">降雨：{f.psr}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 訊息區 */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-gradient-to-b from-orange-50/40 to-white p-4">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                    m.sender === 'user'
                      ? 'rounded-tr-sm bg-slate-900 text-white'
                      : 'rounded-tl-sm border border-orange-100 bg-white text-slate-700'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* 隨頁面動態切換的快捷提問列 */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-orange-100/70 bg-orange-50/30 px-3 py-2 shrink-0">
            {pageContext.quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                className="shrink-0 rounded-full border border-orange-200 bg-white px-2.5 py-1 text-[11px] font-bold text-orange-700 transition hover:bg-orange-500 hover:text-white cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* 輸入列 */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-orange-100 bg-white p-3 shrink-0"
          >
            <input
              type="text"
              value={input}
              onFocus={() => status === 'default' && setStatus('curious')}
              onBlur={() => status === 'curious' && setStatus('default')}
              onChange={(e) => setInput(e.target.value)}
              placeholder="問問天氣、離港注意或推薦房源..."
              className="flex-1 rounded-2xl border border-orange-200/80 bg-orange-50/40 px-3.5 py-2 text-sm text-slate-700 outline-none transition focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200"
            />
            <button
              type="submit"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20 transition hover:brightness-105 active:scale-95 cursor-pointer"
              aria-label="發送訊息"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}

      {/* ==================================================================== */}
      {/* B. 未展開聊天室時：Buddy 頭像上方智能關懷氣泡（手機與桌面皆可見）    */}
      {/* ==================================================================== */}
      {!isOpen && showAutoBubble && showRichCareCard && activeCare && (
        <div
          className={`pointer-events-auto relative mb-3 w-[276px] sm:w-[330px] rounded-2xl border p-3.5 shadow-xl backdrop-blur-md transition-all duration-300 animate-in fade-in slide-in-from-bottom-2 ${
            activeCare.category === 'warning'
              ? 'border-rose-200 bg-rose-50/95 text-slate-900'
              : 'border-orange-200/85 bg-white/95 text-slate-800'
          }`}
        >
          {/* 頂部：關懷分類標籤 + 香港即時溫濕度（點開未來 3 日預報） + 關閉 */}
          <div className="mb-1.5 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {renderCategoryIcon(activeCare.category)}
              <span
                className={`truncate text-xs font-black ${
                  activeCare.category === 'warning' ? 'text-rose-600' : 'text-orange-600'
                }`}
              >
                {activeCare.badge}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {weather?.temp !== null && weather?.temp !== undefined && (
                <button
                  type="button"
                  onClick={() => setShowForecast((p) => !p)}
                  className="inline-flex items-center gap-0.5 rounded-full border border-orange-200/70 bg-orange-50 px-2 py-0.5 text-[10.5px] font-bold text-slate-700 transition hover:bg-orange-100 cursor-pointer"
                  title="查看未來 3 日香港天氣"
                >
                  <Thermometer size={10} className="text-orange-500" />
                  {weather.temp}°C
                  {weather.humidity !== null && (
                    <>
                      <Droplets size={9} className="ml-0.5 text-sky-500" />
                      {weather.humidity}%
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleDismissBubble}
                className="rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                aria-label="暫時收起提醒"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {/* 關懷正文 */}
          <p className="text-xs sm:text-[12.5px] font-medium leading-relaxed text-slate-700">
            {activeCare.text}
          </p>

          {/* 可展開：未來 3 日香港天氣與降雨率 */}
          {showForecast && weather && weather.forecasts.length > 0 && (
            <div className="mt-2.5 space-y-1 border-t border-orange-100 pt-2">
              <div className="flex justify-between text-[10px] font-bold text-slate-500">
                <span>香港天文台未來 3 日預報</span>
                <span>降雨概率</span>
              </div>
              {weather.forecasts.map((f) => (
                <div
                  key={f.dateStr}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-2 py-1 text-[11px]"
                >
                  <span className="font-bold text-slate-700">
                    {f.dateStr} {f.week}{' '}
                    <span className="ml-1 font-mono text-slate-600">
                      {f.minTemp}–{f.maxTemp}°C
                    </span>
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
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

          {/* 底部互動列：切換下一句關心 / 直接打開對話 */}
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px]">
            {careQueue.length > 1 ? (
              <button
                type="button"
                onClick={nextCareMessage}
                className="inline-flex items-center gap-1 font-bold text-slate-500 transition hover:text-orange-600 cursor-pointer"
              >
                <Sparkles size={11} className="text-orange-500" />
                換一句貼士 ({(careIdx % careQueue.length) + 1}/{careQueue.length})
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={() => {
                setIsOpen(true);
                setShowAutoBubble(false);
                if (activeCare.quickAsk) {
                  sendMessage(activeCare.quickAsk);
                }
              }}
              className="font-black text-orange-600 hover:underline cursor-pointer"
            >
              {activeCare.quickAsk ? `${activeCare.quickAsk} →` : '搵 Buddy 傾計 →'}
            </button>
          </div>

          {/* 指向下方 Buddy 圓形頭像的對話尖角 */}
          <div
            className={`absolute -bottom-2 right-7 h-3.5 w-3.5 rotate-45 border-b border-r ${
              activeCare.category === 'warning'
                ? 'border-rose-200 bg-rose-50'
                : 'border-orange-200/85 bg-white'
            }`}
          />
        </div>
      )}

      {/* ==================================================================== */}
      {/* C. 右下角常駐懸浮觸發按鈕：完整保留 Muse 圓形純白外框風格            */}
      {/* ==================================================================== */}
      <div className="pointer-events-auto group relative flex items-center">
        {/* 內頁簡潔橫向提示氣泡（或當首頁大氣泡收合時滑鼠懸停顯示） */}
        {!isOpen && (!showRichCareCard || !showAutoBubble) && (
          <div
            className={`pointer-events-none mr-3 hidden sm:flex items-center gap-1.5 whitespace-nowrap rounded-2xl border border-slate-200/80 bg-white/95 backdrop-blur-md px-3.5 py-2 text-xs font-bold text-slate-700 shadow-lg transition-all duration-300 ${
              showAutoBubble && !showRichCareCard
                ? 'opacity-100 translate-x-0'
                : 'opacity-0 translate-x-2 group-hover:opacity-100 group-hover:translate-x-0'
            }`}
          >
            <Sparkles size={13} className="text-orange-500 shrink-0" />
            <span>
              {isHomePage && weather?.temp !== null && weather?.temp !== undefined
                ? `香港 ${weather.temp}°C · 點我看今日生活與選房貼士 🧡`
                : pageContext.bubbleText}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setIsOpen((prev) => !prev);
            setShowAutoBubble(false);
            setStatus('curious');
            setTimeout(() => setStatus('default'), 1500);
          }}
          aria-label="開啟 Buddy AI 助理"
          className="relative h-16 w-16 sm:h-[74px] sm:w-[74px] transition-all duration-300 hover:-translate-y-1 active:scale-95 cursor-pointer"
        >
          {/* 外層純白圓框 */}
          <div className="h-full w-full overflow-hidden rounded-full border-[3px] border-white bg-white ring-1 ring-slate-200/90 shadow-xl shadow-slate-900/15 transition-all duration-300 group-hover:ring-orange-400">
            <img
              src={currentAvatar}
              alt="Buddy AI"
              className={`h-full w-full object-cover object-top scale-[1.12] transition-transform duration-300 group-hover:scale-[1.2] ${MOTION_CLASS[status]}`}
            />
          </div>

          {/* 左上角香港即時氣溫迷你膠囊（收起氣泡時仍一眼看到氣溫） */}
          {!isOpen && weather?.temp !== null && weather?.temp !== undefined && (
            <span className="absolute -top-1 -left-2 rounded-full border border-orange-200 bg-white/95 px-1.5 py-0.5 text-[10px] font-black text-slate-700 shadow-sm">
              {weather.temp}°C
            </span>
          )}

          {/* 右下角 Muse 風格小白圓徽章 */}
          <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-slate-50 text-orange-500 shadow-md">
            {costume !== 'default' ? (
              <span className="text-[11px] leading-none">✨</span>
            ) : (
              <MessageCircle size={12} className="fill-orange-500/15" />
            )}
          </span>
        </button>
      </div>
    </div>
  );
}
