// [官網 primeliving-web] components/BuddyAIAssistant.tsx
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
import { isWithin2027NewYearWindow } from '@/components/BuddyProactiveCare';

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

/** 依香港時區安全取得當前年份（確保跨年 00:00 HK 時間準時切換 2027） */
function getCurrentHKYear(): number {
  const parts = getHKDateParts() as { year?: number; month: number; day: number };
  if (parts?.year && parts.year >= 2026) return parts.year;
  try {
    const y = Number(
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong', year: 'numeric' }).format(
        new Date()
      )
    );
    return y || 2027;
  } catch {
    return new Date().getFullYear();
  }
}

/** 判斷目前是否處於跨年／元旦／農曆新年後 30 天檔期，並產生對應置頂賀歲關懷卡 */
function getFestiveNewYearCare(): {
  isNewYearSeason: boolean;
  isJanFirstWeek: boolean;
  careItem: BuddyCareMessage | null;
} {
  const { month: m, day: d } = getHKDateParts();
  const hkYear = getCurrentHKYear();
  const targetYear = m === 12 ? hkYear + 1 : hkYear; // 12/31 跨年夜直接預祝 2027

  // A. 跨年夜與元旦首週 (12/30 - 1/7)
  if ((m === 12 && d >= 30) || (m === 1 && d <= 7)) {
    const isCountdown = m === 12;
    return {
      isNewYearSeason: true,
      isJanFirstWeek: true,
      careItem: {
        id: `ny-greeting-${targetYear}`,
        category: 'holiday',
        priority: 1,
        badge: isCountdown
          ? `🎊 迎接 ${targetYear} 跨年祝福`
          : `🎊 ${targetYear} 元旦・新年快樂`,
        text: isCountdown
          ? `準備跨入 ${targetYear} 啦！Buddy 預祝你元旦快樂、心想事成 ✨ ${targetYear} 春季與秋季入學直營房源現已開放搶先鎖房！`
          : `Happy New Year！Buddy 祝你 ${targetYear} 萬事勝意、學業事業步步高升 🧧 新一年赴港升學或工作，${targetYear} 直營好房隨時幫你推薦！`,
        expression: 'celebration',
        quickAsk: `查詢 ${targetYear} 最新可預訂房源`,
      },
    };
  }

  // B. 元旦後至農曆新年後 30 天（同步 isWithin2027NewYearWindow，2027-03-08 後自動還原）
  if (isWithin2027NewYearWindow()) {
    return {
      isNewYearSeason: true,
      isJanFirstWeek: false,
      careItem: {
        id: `cny-greeting-${targetYear}`,
        category: 'holiday',
        priority: 1,
        badge: `🧧 ${targetYear} 新春大吉・佳寓賀歲`,
        text: `新一年新氣象！Buddy 祝你 ${targetYear} 平安順遂、大吉大利 🍊 ${targetYear} 學年香港直營公寓早鳥預訂開放中，零中介費拎包入住！`,
        expression: 'celebration',
        quickAsk: `推薦 ${targetYear} 近大學直營房源`,
      },
    };
  }

  return { isNewYearSeason: false, isJanFirstWeek: false, careItem: null };
}

const getPageContext = (pathname: string, isFestiveNY: boolean): PageContext => {
  if (pathname.startsWith('/properties')) {
    return {
      bubbleText: isFestiveNY
        ? '🧧 2027 新年快樂！跟我說預算和學校，幫你篩選 2027 直營好房 🏠'
        : '挑房有疑問？跟我說預算和學校，幫你篩選 🏠',
      quickPrompts: ['查詢 2027 最新可預訂房源', '近中大/教大有房嗎？', '租金包含水電網嗎？', '未來幾日香港天氣？'],
    };
  }
  if (pathname.startsWith('/encyclopedia')) {
    return {
      bubbleText: '對這個屋苑的交通或周邊有疑問嗎？問我喔 🚇',
      quickPrompts: ['推薦 2027 近大學房源', '租金包含水電網嗎？', '如何預約看房？'],
    };
  }
  if (pathname.startsWith('/guides')) {
    return {
      bubbleText: '看攻略累了嗎？直接問我 2027 租房流程最快 ✨',
      quickPrompts: ['押金怎麼計算？', '如何預約看房？', '離港放假房間注意咩？'],
    };
  }
  if (pathname.startsWith('/tenant-portal')) {
    return {
      bubbleText: isFestiveNY
        ? '🎊 2027 新年快樂！查閱雙語電子合約、帳單或報修都可以找我 📋'
        : '租客專區小管家在這！查帳單或報修都可以找我 📋',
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
    bubbleText: isFestiveNY
      ? '🎊 2027 新年快樂！我是 Buddy，想找香港哪一區的理想家呢？🧧'
      : '嗨！我是 Buddy，想找香港哪一區的理想家呢？🧡',
    quickPrompts: [
      '查詢 2027 最新可預訂房源',
      '未來幾日香港天氣？',
      '租金包含水電網嗎？',
      '離港放假房間注意咩？',
    ],
  };
};

// ★ 版本號升至 v2，確保跨年上線時舊訪客不會被舊 sessionStorage 快取卡在 default 造型
const SETTINGS_CACHE_KEY = 'pl_buddy_settings_v2_2027';
const SETTINGS_TTL_MS = 15 * 60 * 1000;

export default function BuddyAIAssistant() {
  const pathname = usePathname() || '/';
  const isHomePage = pathname === '/';

  const festiveMeta = useMemo(() => getFestiveNewYearCare(), []);
  const [costume, setCostume] = useState<BuddyCostume>(
    festiveMeta.isNewYearSeason ? 'new_year' : 'default'
  );
  const isNewYearLook = costume === 'new_year';

  const pageContext = useMemo(
    () => getPageContext(pathname, isNewYearLook),
    [pathname, isNewYearLook]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<BuddyExpression>('default');
  const [avatarFallback, setAvatarFallback] = useState(false);
  const [customAnnouncement, setCustomAnnouncement] = useState<string | null>(null);

  // 智能天氣與主動關懷狀態
  const [weather, setWeather] = useState<HKWeatherSnapshot | null>(null);
  const [careQueue, setCareQueue] = useState<BuddyCareMessage[]>([]);
  const [careIdx, setCareIdx] = useState(0);
  const [browsingOverride, setBrowsingOverride] = useState<BuddyCareMessage | null>(null);
  const [showAutoBubble, setShowAutoBubble] = useState(false);
  const [showForecast, setShowForecast] = useState(false);

  const [messages, setMessages] = useState<{ sender: 'user' | 'buddy'; text: string }[]>(() => [
    {
      sender: 'buddy',
      text: festiveMeta.isNewYearSeason
        ? '🎊 2027 元旦及新年快樂！歡迎來到 Prime Living 佳寓 🧧 我是換上賀歲新裝的小管家 Buddy，祝你新一年萬事勝意！除了幫你挑選 2027 香港直營好房，也會隨時提醒你香港天氣與生活大小事喔！'
        : '哈囉！歡迎來到 Prime Living 佳寓 🧡 我是你的專屬小管家 Buddy，除了幫你挑香港好房，也會隨時提醒你香港天氣與生活大小事喔！',
    },
  ]);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const hasInjectedSmartWelcome = useRef(false);
  const scrollMilestones = useRef<{ mid: boolean; deep: boolean }>({ mid: false, deep: false });
  const overrideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ==========================================================================
  // 1. 節慶自動換裝（2027 新年視窗至農曆新年後 30 天自動還原）+ Firestore 快取讀取
  // ==========================================================================
  useEffect(() => {
    const detectHKCostume = (): BuddyCostume => {
      // ★ 方案 2 同步：2026-12-30 至 2027-03-08（農曆新年後 30 天）統一啟用新年造型
      if (isWithin2027NewYearWindow()) return 'new_year';
      const { month: m, day: d } = getHKDateParts();
      if (m === 12 && d >= 10 && d <= 28) return 'christmas';
      if (m === 10 && d >= 24 && d <= 31) return 'halloween';
      if ((m === 1 && d >= 22) || (m === 2 && d <= 20)) return 'new_year';
      return 'default';
    };

    const autoCostume = detectHKCostume();
    setCostume(autoCostume);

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
          // 若後台設為 'default' 且當前正值元旦/新春期間，保留節慶自動換裝；若指定其他造型則優先套用
          const validCostume =
            override && ['new_year', 'halloween', 'christmas'].includes(override)
              ? override
              : override === 'default' && !festiveMeta.isNewYearSeason
              ? 'default'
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
        // Firestore Rules 限制時安靜退回本地香港時區節慶判斷
      }
    }

    loadPublicBuddySettings();
  }, [festiveMeta.isNewYearSeason]);

  // ==========================================================================
  // 2. 初始化關懷隊列（置頂注入 2027 元旦/新年祝福卡）+ 香港天文台 (HKO) 數據
  // ==========================================================================
  const mergeFestiveIntoQueue = useCallback(
    (baseQueue: BuddyCareMessage[]): BuddyCareMessage[] => {
      if (!festiveMeta.careItem) return baseQueue;
      const warnings = baseQueue.filter((item) => item.category === 'warning');
      const others = baseQueue.filter(
        (item) => item.category !== 'warning' && item.id !== festiveMeta.careItem?.id
      );
      // 惡劣天氣警告維持第一優先，其次立即顯示 2027 元旦/新年賀歲祝福
      return [...warnings, festiveMeta.careItem, ...others];
    },
    [festiveMeta.careItem]
  );

  useEffect(() => {
    let mounted = true;
    const initialQueue = mergeFestiveIntoQueue(buildBuddyCareQueue(null, customAnnouncement));
    setCareQueue(initialQueue);

    fetchHKWeatherSnapshot().then((snap) => {
      if (!mounted || !snap) return;
      setWeather(snap);
      const enrichedQueue = mergeFestiveIntoQueue(buildBuddyCareQueue(snap, customAnnouncement));
      setCareQueue(enrichedQueue);
      setCareIdx(0);

      if (!hasInjectedSmartWelcome.current && enrichedQueue.length > 0) {
        hasInjectedSmartWelcome.current = true;
        // 若第一則是剛講過的新年祝福，聊天室第二句自動補上即時香港天氣貼士，資訊更立體
        const weatherOrNextTip =
          enrichedQueue.find((c) => c.id !== festiveMeta.careItem?.id) || enrichedQueue[0];
        if (weatherOrNextTip) {
          setMessages((prev) =>
            prev.length === 1
              ? [
                  ...prev,
                  {
                    sender: 'buddy',
                    text: `【${weatherOrNextTip.badge}】${weatherOrNextTip.text}`,
                  },
                ]
              : prev
          );
        }
      }
    });

    return () => {
      mounted = false;
    };
  }, [customAnnouncement, festiveMeta.careItem, mergeFestiveIntoQueue]);

  // ==========================================================================
  // 3. 路由與自動關懷氣泡觸發邏輯（元旦首週內頁亦顯示精緻賀歲卡）
  // ==========================================================================
  useEffect(() => {
    // 在外部免登入簽約頁保持安靜，避免遮擋合約手寫簽名板
    if (
      isOpen ||
      pageContext.compact ||
      pathname.startsWith('/sign/') ||
      pathname.startsWith('/sales-sign')
    ) {
      setShowAutoBubble(false);
      return;
    }

    const hasWarning = careQueue.some((m) => m.category === 'warning');
    let isMuted = false;
    try {
      isMuted = sessionStorage.getItem('pl_buddy_bubble_muted_2027') === '1';
    } catch {
      // ignore
    }

    if (isMuted && !hasWarning) return;

    const topExpr =
      isHomePage && careQueue[0]?.expression
        ? careQueue[0].expression
        : isNewYearLook
        ? 'celebration'
        : 'curious';
    setStatus(topExpr);

    const openTimer = setTimeout(() => setShowAutoBubble(true), isHomePage ? 900 : 350);
    const resetExprTimer = setTimeout(() => setStatus('default'), 2400);

    const autoHideTimer =
      !isHomePage && !hasWarning ? setTimeout(() => setShowAutoBubble(false), 6500) : null;

    return () => {
      clearTimeout(openTimer);
      clearTimeout(resetExprTimer);
      if (autoHideTimer) clearTimeout(autoHideTimer);
    };
  }, [pathname, isOpen, isHomePage, pageContext.compact, careQueue, isNewYearLook]);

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
    if (
      !isHomePage ||
      !showAutoBubble ||
      isOpen ||
      showForecast ||
      browsingOverride ||
      careQueue.length <= 1
    ) {
      return;
    }
    const timer = setInterval(nextCareMessage, 16000);
    return () => clearInterval(timer);
  }, [
    isHomePage,
    showAutoBubble,
    isOpen,
    showForecast,
    browsingOverride,
    careQueue.length,
    nextCareMessage,
  ]);

  // ==========================================================================
  // 4. 首頁捲動感知 + 支援外部組件 CustomEvent 喚醒對話框
  // ==========================================================================
  const triggerBrowsingCare = useCallback((badge: string, text: string) => {
    let isMuted = false;
    try {
      isMuted = sessionStorage.getItem('pl_buddy_bubble_muted_2027') === '1';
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

  const sendMessage = useCallback(
    async (textToSend: string) => {
      const userText = textToSend.trim().slice(0, 300);
      if (!userText) return;

      setMessages((prev) => [...prev, { sender: 'user', text: userText }]);
      setInput('');
      setStatus('thinking');

      try {
        await new Promise((res) => setTimeout(res, 500));

        // ★ 2027 元旦、新年祝福與 2027 房源專屬智慧回覆攔截
        const lower = userText.toLowerCase();
        const isNewYearGreeting =
          /新年|元旦|跨年|快樂|恭喜|發財|利是|紅包|happy new year/.test(lower);
        const is2027BookingAsk =
          /2027/.test(lower) && /房|租|預訂|預定|入學|早鳥|幾時|開放/.test(lower);

        if (isNewYearGreeting && !is2027BookingAsk) {
          setStatus('celebration');
          setMessages((prev) => [
            ...prev,
            {
              sender: 'buddy',
              text: '🎊 2027 元旦及新年快樂！Buddy 祝你新一年身體健康、萬事勝意、在香港生活同學習都順風順水 🧧✨\n\n如果今年有計畫赴港升學、實習或換新居，佳寓 2027 全新直營房源已經開放早鳥諮詢，隨時告訴我你想找哪間大學或地鐵沿線喔！',
            },
          ]);
          return;
        }

        if (is2027BookingAsk) {
          setStatus('celebration');
          setMessages((prev) => [
            ...prev,
            {
              sender: 'buddy',
              text: '🏠 2027 全新年度／秋季入學直營房源現已開放早鳥預訂與候補鎖位！\n\n• 熱門地段：沙田／大圍／大埔／石門（東鐵線直達中大、城大、浸大、教大、理大）\n• 官方直營：零中介費、傢俬家電齊全、包 Wi-Fi 及每週公共空間清潔\n• 正規保障：採用 2027 最新雙語電子許用協議，手機即可線上簽約鎖房\n\n你可以前往「房源總覽」挑選心水房間，或直接告訴我你的【目標大學／預算】，我幫你配對！',
            },
          ]);
          return;
        }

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
    },
    [pathname, weather]
  );

  useEffect(() => {
    const onOpenAssistant = (e: Event) => {
      const preset = (e as CustomEvent<{ presetPrompt?: string }>)?.detail?.presetPrompt;
      setIsOpen(true);
      setShowAutoBubble(false);
      if (preset) {
        sendMessage(preset);
      }
    };
    window.addEventListener('pl:open-buddy-assistant', onOpenAssistant);
    return () => window.removeEventListener('pl:open-buddy-assistant', onOpenAssistant);
  }, [sendMessage]);

  useEffect(() => {
    if (!isHomePage) return;

    const onCustomContext = (e: Event) => {
      const detail = (e as CustomEvent<{ section: string; message: string }>).detail;
      if (detail?.message) {
        triggerBrowsingCare('貼心瀏覽導覽', detail.message);
      }
    };

    const onScroll = () => {
      if (isOpen) return;
      const y = window.scrollY;
      if (!scrollMilestones.current.mid && y > 520 && y < 1100) {
        scrollMilestones.current.mid = true;
        triggerBrowsingCare(
          '2027 生活圈選區貼士',
          '睇緊大學同通勤生活圈？大圍、沙田同大埔搭東鐵返學超方便，出門實地睇樓前記得睇埋我上面嘅香港天氣提醒呀 🚇'
        );
      } else if (!scrollMilestones.current.deep && y >= 1250) {
        scrollMilestones.current.deep = true;
        triggerBrowsingCare(
          '2027 拎包入住貼士',
          '佳寓 2027 直營房源全部包傢俬 Wi-Fi 同每週公共清潔！見到心水盤源如果滿租，點卡片登記候補管家會優先幫你留位 🏠'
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

  // 頭像路徑解析：若新年服裝圖檔尚未上傳導致 onError，自動退回 default 確保不破圖
  const currentAvatar = useMemo(() => {
    if (avatarFallback) return BUDDY_ASSETS.default;
    if (status === 'default' && costume !== 'default') {
      return BUDDY_ASSETS[costume];
    }
    return BUDDY_ASSETS[status];
  }, [avatarFallback, status, costume]);

  const handleDismissBubble = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowAutoBubble(false);
    setShowForecast(false);
    try {
      sessionStorage.setItem('pl_buddy_bubble_muted_2027', '1');
    } catch {
      // ignore
    }
  };

  // ★ 方案 2：2027 新年視窗內（至農曆新年後 30 天，即 2027-03-08）由 BuddyProactiveCare 接管新年卡，避免雙氣泡重疊
  const isExternalFestiveCardActive =
    isWithin2027NewYearWindow() &&
    !pathname.startsWith('/tenant-portal/dashboard') &&
    !pathname.startsWith('/sign') &&
    !pathname.startsWith('/sales-sign');

  const activeCare: BuddyCareMessage | null = browsingOverride || careQueue[careIdx] || null;
  const showRichCareCard =
    !isExternalFestiveCardActive &&
    (isHomePage ||
      festiveMeta.isJanFirstWeek ||
      activeCare?.category === 'warning' ||
      Boolean(browsingOverride));

  const renderCategoryIcon = (cat?: BuddyCareCategory) => {
    switch (cat) {
      case 'warning':
        return <AlertTriangle size={14} className="text-rose-500 shrink-0" />;
      case 'weather':
        return <CloudRain size={14} className="text-sky-500 shrink-0" />;
      case 'holiday':
        return <CalendarHeart size={14} className="text-rose-600 shrink-0" />;
      case 'school':
        return <GraduationCap size={14} className="text-emerald-600 shrink-0" />;
      case 'browsing':
        return <Compass size={14} className="text-orange-500 shrink-0" />;
      default:
        return <Sun size={14} className="text-amber-500 shrink-0" />;
    }
  };

  // 主題色系：元旦/新年期間切換為紅金喜慶漸層，平日維持佳寓經典暖橘色
  const headerGradient = isNewYearLook
    ? 'from-red-600 via-rose-600 to-amber-500'
    : 'from-orange-500 via-amber-500 to-orange-600';

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end font-sans print:hidden pointer-events-none">
      {/* ==================================================================== */}
      {/* A. 展開狀態：對話視窗（內建即時香港天氣列 + 未來 3 日預報展開）      */}
      {/* ==================================================================== */}
      {isOpen && (
        <div
          className={`pointer-events-auto mb-3 flex h-[min(520px,76vh)] w-[calc(100vw-2rem)] sm:w-96 flex-col overflow-hidden rounded-3xl border bg-[#FFFDF9]/95 backdrop-blur-xl shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-200 ${
            isNewYearLook
              ? 'border-rose-200/90 shadow-rose-900/20'
              : 'border-orange-200/80 shadow-orange-900/15'
          }`}
        >
          {/* Header：Muse 圓形白框頭像 + 2027 賀歲標識 */}
          <div
            className={`flex items-center justify-between bg-gradient-to-r ${headerGradient} px-4 py-3 text-white shrink-0`}
          >
            <div className="flex items-center gap-3">
              <div className="relative h-12 w-12 shrink-0">
                <div className="h-full w-full overflow-hidden rounded-full border-2 border-amber-100 bg-white shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentAvatar}
                    alt="Buddy"
                    onClick={() => setStatus(isNewYearLook ? 'celebration' : 'curious')}
                    onError={() => setAvatarFallback(true)}
                    className={`h-full w-full cursor-pointer object-cover object-top scale-110 ${MOTION_CLASS[status]}`}
                  />
                </div>
                <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-black tracking-wide">Buddy 佳寓小管家</h3>
                  {isNewYearLook ? (
                    <span className="rounded-full bg-amber-300 text-red-950 px-2 py-0.5 text-[10px] font-black shadow-xs">
                      2027 賀歲版 🧧
                    </span>
                  ) : costume !== 'default' ? (
                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold backdrop-blur-sm">
                      節慶限定
                    </span>
                  ) : null}
                </div>
                <p className="flex items-center gap-1 text-[11px] text-orange-50">
                  <Home size={11} />
                  {weather?.temp !== null && weather?.temp !== undefined
                    ? `香港即時 ${weather.temp}°C${
                        weather.humidity !== null ? ` · 濕度 ${weather.humidity}%` : ''
                      }`
                    : 'Prime Living 2027 AI Assistant'}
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

          {/* 聊天室頂部香港未來 3 日天氣折疊條 */}
          {weather && weather.forecasts.length > 0 && (
            <div
              className={`border-b px-3.5 py-2 shrink-0 ${
                isNewYearLook
                  ? 'border-rose-100 bg-rose-50/60'
                  : 'border-orange-100 bg-orange-50/60'
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-700 flex items-center gap-1">
                  <CloudRain
                    size={13}
                    className={isNewYearLook ? 'text-rose-500' : 'text-orange-500'}
                  />
                  {weather.activeWarnings.length > 0
                    ? `生效警告：${weather.activeWarnings[0]}`
                    : `香港天氣貼士 · 未來幾日 ${weather.forecasts[0].minTemp}–${weather.forecasts[0].maxTemp}°C`}
                </span>
                <button
                  type="button"
                  onClick={() => setShowForecast((p) => !p)}
                  className={`font-black hover:underline cursor-pointer ${
                    isNewYearLook ? 'text-rose-600' : 'text-orange-600'
                  }`}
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
          <div
            className={`flex-1 space-y-3 overflow-y-auto bg-gradient-to-b p-4 ${
              isNewYearLook ? 'from-rose-50/40 to-white' : 'from-orange-50/40 to-white'
            }`}
          >
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                    m.sender === 'user'
                      ? 'rounded-tr-sm bg-slate-900 text-white'
                      : isNewYearLook
                      ? 'rounded-tl-sm border border-rose-100 bg-white text-slate-700'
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
          <div
            className={`flex gap-1.5 overflow-x-auto border-t px-3 py-2 shrink-0 ${
              isNewYearLook
                ? 'border-rose-100/70 bg-rose-50/30'
                : 'border-orange-100/70 bg-orange-50/30'
            }`}
          >
            {pageContext.quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                className={`shrink-0 rounded-full border bg-white px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  isNewYearLook
                    ? 'border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white'
                    : 'border-orange-200 text-orange-700 hover:bg-orange-500 hover:text-white'
                }`}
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
              maxLength={300}
              value={input}
              onFocus={() => status === 'default' && setStatus('curious')}
              onBlur={() => status === 'curious' && setStatus('default')}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isNewYearLook
                  ? '同 Buddy 講聲新年快樂，或查詢 2027 房源...'
                  : '問問天氣、離港注意或推薦房源...'
              }
              className="flex-1 rounded-2xl border border-orange-200/80 bg-orange-50/40 px-3.5 py-2 text-sm text-slate-700 outline-none transition focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200"
            />
            <button
              type="submit"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-md transition hover:brightness-105 active:scale-95 cursor-pointer ${
                isNewYearLook
                  ? 'from-red-600 to-amber-500 shadow-rose-500/20'
                  : 'from-orange-500 to-amber-500 shadow-orange-500/20'
              }`}
              aria-label="發送訊息"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}

      {/* ==================================================================== */}
      {/* B. 未展開聊天室時：Buddy 頭像上方智能關懷與祝福氣泡（期滿自動恢復）  */}
      {/* ==================================================================== */}
      {!isOpen && showAutoBubble && showRichCareCard && activeCare && (
        <div
          className={`pointer-events-auto relative mb-3 w-[282px] sm:w-[336px] rounded-2xl border p-3.5 shadow-xl backdrop-blur-md transition-all duration-300 animate-in fade-in slide-in-from-bottom-2 ${
            activeCare.category === 'warning'
              ? 'border-rose-300 bg-rose-50/95 text-slate-900'
              : isNewYearLook && activeCare.category === 'holiday'
              ? 'border-amber-300/90 bg-gradient-to-br from-white via-[#FFFDF9] to-rose-50/90 text-slate-800 ring-1 ring-rose-200/60'
              : 'border-orange-200/85 bg-white/95 text-slate-800'
          }`}
        >
          {/* 頂部：關懷分類標籤 + 香港即時溫濕度 + 關閉 */}
          <div className="mb-1.5 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {renderCategoryIcon(activeCare.category)}
              <span
                className={`truncate text-xs font-black ${
                  activeCare.category === 'warning'
                    ? 'text-rose-600'
                    : isNewYearLook && activeCare.category === 'holiday'
                    ? 'text-red-600'
                    : 'text-orange-600'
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
                <Sparkles
                  size={11}
                  className={isNewYearLook ? 'text-rose-500' : 'text-orange-500'}
                />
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
              className={`font-black hover:underline cursor-pointer ${
                isNewYearLook ? 'text-red-600' : 'text-orange-600'
              }`}
            >
              {activeCare.quickAsk ? `${activeCare.quickAsk} →` : '搵 Buddy 傾計 →'}
            </button>
          </div>

          {/* 指向下方 Buddy 圓形頭像的對話尖角 */}
          <div
            className={`absolute -bottom-2 right-7 h-3.5 w-3.5 rotate-45 border-b border-r ${
              activeCare.category === 'warning'
                ? 'border-rose-300 bg-rose-50'
                : isNewYearLook && activeCare.category === 'holiday'
                ? 'border-amber-300 bg-rose-50'
                : 'border-orange-200/85 bg-white'
            }`}
          />
        </div>
      )}

      {/* ==================================================================== */}
      {/* C. 右下角常駐懸浮觸發按鈕：Muse 純白圓框 + 2027 新年賀歲金章         */}
      {/* ==================================================================== */}
      <div className="pointer-events-auto group relative flex items-center">
        {!isOpen && (!showRichCareCard || !showAutoBubble) && !isExternalFestiveCardActive && (
          <div
            className={`pointer-events-none mr-3 hidden sm:flex items-center gap-1.5 whitespace-nowrap rounded-2xl border border-slate-200/80 bg-white/95 backdrop-blur-md px-3.5 py-2 text-xs font-bold text-slate-700 shadow-lg transition-all duration-300 ${
              showAutoBubble && !showRichCareCard
                ? 'opacity-100 translate-x-0'
                : 'opacity-0 translate-x-2 group-hover:opacity-100 group-hover:translate-x-0'
            }`}
          >
            <Sparkles
              size={13}
              className={isNewYearLook ? 'text-rose-500 shrink-0' : 'text-orange-500 shrink-0'}
            />
            <span>
              {isHomePage && weather?.temp !== null && weather?.temp !== undefined
                ? isNewYearLook
                  ? `🎊 2027 新年快樂 · 香港 ${weather.temp}°C · 點我看賀歲選房貼士 🧧`
                  : `香港 ${weather.temp}°C · 點我看今日生活與選房貼士 🧡`
                : pageContext.bubbleText}
            </span>
          </div>
        )}

        <button
          type="button"
          data-buddy-trigger="true"
          onClick={() => {
            setIsOpen((prev) => !prev);
            setShowAutoBubble(false);
            setStatus(isNewYearLook ? 'celebration' : 'curious');
            setTimeout(() => setStatus('default'), 1500);
          }}
          aria-label="開啟 Buddy AI 助理"
          className="relative h-16 w-16 sm:h-[74px] sm:w-[74px] transition-all duration-300 hover:-translate-y-1 active:scale-95 cursor-pointer"
        >
          {/* 外層純白圓框（新年期間帶暖金喜慶外環） */}
          <div
            className={`h-full w-full overflow-hidden rounded-full border-[3px] border-white bg-white shadow-xl transition-all duration-300 ${
              isNewYearLook
                ? 'ring-2 ring-amber-400/90 shadow-rose-900/20 group-hover:ring-red-500'
                : 'ring-1 ring-slate-200/90 shadow-slate-900/15 group-hover:ring-orange-400'
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentAvatar}
              alt="Buddy AI"
              onError={() => setAvatarFallback(true)}
              className={`h-full w-full object-cover object-top scale-[1.12] transition-transform duration-300 group-hover:scale-[1.2] ${MOTION_CLASS[status]}`}
            />
          </div>

          {/* 右上角 2027 新年限定迷你賀歲金章 */}
          {!isOpen && isNewYearLook && (
            <span className="absolute -top-1.5 -right-1.5 rounded-full border border-white bg-gradient-to-r from-red-600 to-amber-500 px-1.5 py-0.5 text-[9.5px] font-black text-white shadow-md">
              2027
            </span>
          )}

          {/* 左上角香港即時氣溫迷你膠囊 */}
          {!isOpen && weather?.temp !== null && weather?.temp !== undefined && (
            <span className="absolute -top-1 -left-2 rounded-full border border-orange-200 bg-white/95 px-1.5 py-0.5 text-[10px] font-black text-slate-700 shadow-sm">
              {weather.temp}°C
            </span>
          )}

          {/* 右下角 Muse 風格小圓徽章 */}
          <span
            className={`absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white shadow-md ${
              isNewYearLook ? 'bg-red-50 text-red-600' : 'bg-slate-50 text-orange-500'
            }`}
          >
            {isNewYearLook ? (
              <span className="text-[12px] leading-none" role="img" aria-label="Red Packet">
                🧧
              </span>
            ) : costume !== 'default' ? (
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
