// [官網 primeliving-web] lib/buddy-intelligence.ts
/**
 * Buddy 智能關懷與本地問答引擎 (lib/buddy-intelligence.ts)
 * - 數據源：香港天文台 (HKO) 官方開放數據 API (rhrread 即時天氣 / warnsum 警告 / fnd 九天預報)
 * - 時區安全：強制鎖定 Asia/Hong_Kong (UTC+8)，避免海外或內地訪客時區偏移
 * - 零金鑰風險：純公開政府端點 + sessionStorage 15 分鐘快取 + 5 秒 Timeout 保護
 */

export type BuddyCareCategory =
  | 'warning'   // 天文台惡劣天氣警告（最高優先）
  | 'holiday'   // 法定假期前後提醒 & 重大節日祝福
  | 'weather'   // 即時與未來幾天天氣提醒（帶傘、落雨關窗、潮濕抽濕、降溫添衣）
  | 'school'    // 香港大學學期、Final 考試、寒暑假離港/開學關懷
  | 'browsing'  // 瀏覽進度與區塊停留關心
  | 'greeting'; // 早午晚時段問候

export interface BuddyCareMessage {
  id: string;
  category: BuddyCareCategory;
  priority: number;
  badge: string;
  text: string;
  expression?: 'default' | 'curious' | 'celebration';
  quickAsk?: string; // 點擊可直接在對話框展開詢問
}

export interface DayForecastSummary {
  dateStr: string; // MM/DD
  week: string;    // 星期幾
  minTemp: number;
  maxTemp: number;
  psr: string;     // 降雨概率：低 / 中低 / 中 / 中高 / 高
  desc: string;
}

export interface HKWeatherSnapshot {
  temp: number | null;
  humidity: number | null;
  activeWarnings: string[];
  warningCodes: string[];
  forecasts: DayForecastSummary[]; // 未來 3 日預報
  updatedAt: number;
}

// ============================================================================
// 1. 香港時區日期解析工具 (強制鎖定 Asia/Hong_Kong)
// ============================================================================
export function getHKDateParts(now = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour === '24' ? '0' : parts.hour);
  const isoDate = `${parts.year}-${parts.month}-${parts.day}`;
  return { year, month, day, hour, isoDate };
}

function diffDays(targetIso: string, todayIso: string): number {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [cy, cm, cd] = todayIso.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(cy, cm - 1, cd)) / 86_400_000);
}

// ============================================================================
// 2. 2026 跨年至 2028 元旦 香港法定公眾假期與重大節日日曆
//    區分 festive (喜慶祝福，觸發 celebration 表情) 與 solemn (清明/重陽莊重出行提醒)
// ============================================================================
interface HKCalendarEvent {
  date: string;
  endDate?: string;
  name: string;
  type: 'statutory' | 'festival';
  tone: 'festive' | 'solemn';
  isLongBreak?: boolean;
  dayOfText: string;
  quickAsk?: string;
}

const HK_EVENTS: HKCalendarEvent[] = [
  {
    date: '2026-12-31',
    name: '2027 跨年除夕夜',
    type: 'festival',
    tone: 'festive',
    dayOfText: '今晚就係跨年夜啦 ✨ 出門倒數睇煙花人多擠迫，記得看管好隨身財物，Buddy 預祝你 2027 元旦快樂、萬事勝意！',
    quickAsk: '查詢 2027 最新可預訂房源',
  },
  // 2027 全年法定假期與重要節慶
  {
    date: '2027-01-01',
    endDate: '2027-01-03',
    name: '2027 元旦連假',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfText: 'Happy New Year 2027 元旦快樂 🎊！新一年佳寓繼續陪你喺香港安心生活、學業事業步步高陞！2027 學年直營房源現已開放早鳥預訂！',
    quickAsk: '查詢 2027 最新可預訂房源',
  },
  {
    date: '2027-02-05',
    name: '年廿九團年除夕',
    type: 'festival',
    tone: 'festive',
    dayOfText: '今日係年廿九除夕！如返鄉過年離開公寓，出門前務必鎖緊門窗、關妥冷氣熱水爐同清走雪櫃易壞食物呀 🧧',
    quickAsk: '離港放假房間要注意咩？',
  },
  {
    date: '2027-02-06',
    endDate: '2027-02-09',
    name: '2027 農曆新年假期',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfText: '恭喜發財 🧧！Buddy 祝你 2027 新春大吉、身體健康、學業進步、心想事成！',
    quickAsk: '查詢 2027 最新可預訂房源',
  },
  {
    date: '2027-02-14',
    name: '情人節',
    type: 'festival',
    tone: 'festive',
    dayOfText: '情人節快樂 💐！無論同另一半定好朋友一齊過，祝你今日甜甜蜜蜜、心情靚靚！',
  },
  {
    date: '2027-02-20',
    name: '元宵節',
    type: 'festival',
    tone: 'festive',
    dayOfText: '元宵節快樂 🏮！今晚食碗湯圓，祝 2027 新學期同工作都圓圓滿滿！',
  },
  {
    date: '2027-03-26',
    endDate: '2027-03-29',
    name: '復活節長假',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfText: '復活節四日長假愉快 🐣！難得連假好好休息叉電，出遠門前記得檢查房間窗戶同電源呀！',
  },
  {
    date: '2027-04-05',
    name: '清明節',
    type: 'statutory',
    tone: 'solemn',
    isLongBreak: true,
    dayOfText: '今日係清明節公眾假期，外出掃墓或郊遊人流較多，請預留交通時間，出門前亦記得關好房間窗戶防陣雨。',
  },
  {
    date: '2027-05-01',
    name: '勞動節',
    type: 'statutory',
    tone: 'festive',
    dayOfText: '五一勞動節假期愉快 ✨！平日返工返學辛苦晒，今日好好放鬆休息一下啦！',
  },
  {
    date: '2027-05-09',
    name: '母親節',
    type: 'festival',
    tone: 'festive',
    dayOfText: '今日係母親節 🌷！喺香港讀書或工作再忙，都記得打個電話同媽媽講聲母親節快樂呀！',
  },
  {
    date: '2027-05-13',
    name: '佛誕假期',
    type: 'statutory',
    tone: 'festive',
    dayOfText: '今日係佛誕公眾假期！如果去長洲睇飄色太平清醮，天氣熱記得帶夠水同做好防曬呀 ☀️',
  },
  {
    date: '2027-06-09',
    name: '端午節',
    type: 'statutory',
    tone: 'festive',
    dayOfText: '端午安康 🚣！今日食糉或者去海邊睇龍舟之餘，記得多補充水份防中暑呀！',
  },
  {
    date: '2027-06-20',
    name: '父親節',
    type: 'festival',
    tone: 'festive',
    dayOfText: '今日係父親節 💙！記得抽空發個訊息或者打個電話問候爸爸呀！',
  },
  {
    date: '2027-07-01',
    name: '特區成立紀念日',
    type: 'statutory',
    tone: 'festive',
    dayOfText: '七一公眾假期愉快！祝你有個輕鬆寫意嘅休息日 🌟',
  },
  {
    date: '2027-09-15',
    endDate: '2027-09-16',
    name: '中秋節',
    type: 'statutory',
    tone: 'festive',
    dayOfText: '中秋節快樂 🌕！人月兩團圓，食月餅賞月之餘，佳寓永遠係你喺香港最溫暖嘅家！',
  },
  {
    date: '2027-10-01',
    endDate: '2027-10-03',
    name: '國慶日連假',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfText: '十一國慶長週末愉快 🎉！秋高氣爽最適合出門走走放鬆心情！',
  },
  {
    date: '2027-10-08',
    endDate: '2027-10-10',
    name: '重陽節連假',
    type: 'statutory',
    tone: 'solemn',
    isLongBreak: true,
    dayOfText: '今日係重陽節公眾假期，秋日登高行山風大乾燥，記得帶夠飲用水，離開公寓亦請關妥門窗電源。',
  },
  {
    date: '2027-12-22',
    name: '冬至',
    type: 'festival',
    tone: 'festive',
    dayOfText: '冬至快樂 🍲！「冬大過年」，今晚記得早啲收工收學食餐暖笠笠嘅團圓飯！',
  },
  {
    date: '2027-12-25',
    endDate: '2027-12-27',
    name: '聖誕節長假',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfText: 'Merry Christmas 聖誕快樂 🎄！祝你有個溫馨難忘嘅聖誕長假期！',
  },
  {
    date: '2027-12-31',
    name: '除夕跨年夜',
    type: 'festival',
    tone: 'festive',
    dayOfText: '今晚係跨年除夕夜 ✨ 出門倒數記得注意保暖同安全，預祝新一年心想事成！',
  },
  {
    date: '2028-01-01',
    name: '2028 元旦',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfText: 'Happy New Year 2028 元旦快樂 🎉！佳寓祝你新一年萬事勝意！',
  },
];

// ============================================================================
// 3. 香港天文台 (HKO) API 抓取與 15 分鐘快取
// ============================================================================
const HKO_CACHE_KEY = 'pl_buddy_hko_v3_2027';
const HKO_TTL_MS = 15 * 60 * 1000;

async function fetchJsonWithTimeout(url: string, timeoutMs = 5000): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHKWeatherSnapshot(): Promise<HKWeatherSnapshot | null> {
  if (typeof window === 'undefined') return null;

  try {
    const cachedRaw = sessionStorage.getItem(HKO_CACHE_KEY);
    if (cachedRaw) {
      const parsed: HKWeatherSnapshot = JSON.parse(cachedRaw);
      if (Date.now() - parsed.updatedAt < HKO_TTL_MS) return parsed;
    }
  } catch {
    // ignore storage restriction
  }

  try {
    const base = 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php';
    const [rhr, warn, fnd] = await Promise.allSettled([
      fetchJsonWithTimeout(`${base}?dataType=rhrread&lang=tc`),
      fetchJsonWithTimeout(`${base}?dataType=warnsum&lang=tc`),
      fetchJsonWithTimeout(`${base}?dataType=fnd&lang=tc`),
    ]);

    let temp: number | null = null;
    let humidity: number | null = null;

    if (rhr.status === 'fulfilled' && rhr.value) {
      const tArr = rhr.value?.temperature?.data;
      if (Array.isArray(tArr) && tArr.length > 0) {
        const st = tArr.find((x: any) => x.place === '香港天文台') || tArr[0];
        if (typeof st?.value === 'number') temp = st.value;
      }
      const hArr = rhr.value?.humidity?.data;
      if (Array.isArray(hArr) && hArr.length > 0 && typeof hArr[0]?.value === 'number') {
        humidity = hArr[0].value;
      }
    }

    const activeWarnings: string[] = [];
    const warningCodes: string[] = [];
    if (warn.status === 'fulfilled' && warn.value && typeof warn.value === 'object') {
      Object.values(warn.value).forEach((w: any) => {
        if (w && w.name && w.actionCode !== 'CANCEL') {
          activeWarnings.push(w.subtype ? `${w.name}(${w.subtype})` : w.name);
          if (w.code) warningCodes.push(String(w.code));
        }
      });
    }

    const forecasts: DayForecastSummary[] = [];
    if (fnd.status === 'fulfilled' && Array.isArray(fnd.value?.weatherForecast)) {
      fnd.value.weatherForecast.slice(0, 3).forEach((d: any) => {
        const raw = String(d.forecastDate || '');
        const dateStr = raw.length === 8 ? `${raw.slice(4, 6)}/${raw.slice(6, 8)}` : raw;
        forecasts.push({
          dateStr,
          week: String(d.week || ''),
          minTemp: Number(d.forecastMintemp?.value ?? 18),
          maxTemp: Number(d.forecastMaxtemp?.value ?? 24),
          psr: String(d.PSR || '低'),
          desc: String(d.forecastWeather || ''),
        });
      });
    }

    const snapshot: HKWeatherSnapshot = {
      temp,
      humidity,
      activeWarnings,
      warningCodes,
      forecasts,
      updatedAt: Date.now(),
    };

    try {
      sessionStorage.setItem(HKO_CACHE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore
    }
    return snapshot;
  } catch {
    return null;
  }
}

// ============================================================================
// 4. 生成首頁與全站主動關懷訊息隊列
// ============================================================================
export function buildBuddyCareQueue(
  weather: HKWeatherSnapshot | null,
  customAnnouncement?: string | null
): BuddyCareMessage[] {
  const { year, month, day, hour, isoDate } = getHKDateParts();
  const displayYear = month === 12 && day >= 30 ? year + 1 : Math.max(2027, year);
  const queue: BuddyCareMessage[] = [];

  // 0. 後台 settings/general 自訂公告覆寫
  if (customAnnouncement?.trim()) {
    queue.push({
      id: 'admin-announcement',
      category: 'warning',
      priority: 0,
      badge: '佳寓管家公告',
      text: customAnnouncement.trim(),
      expression: 'curious',
    });
  }

  // 1. 天文台即時天氣警告（颱風 / 暴雨 / 雷暴 / 寒冷 / 酷熱）
  if (weather && weather.activeWarnings.length > 0) {
    const codes = weather.warningCodes.join(',');
    const names = weather.activeWarnings.join('、');

    if (/TC8|TC9|TC10|WRAINR|WRAINB/.test(codes)) {
      queue.push({
        id: 'warn-severe',
        category: 'warning',
        priority: 1,
        badge: '惡劣天氣安全警報',
        text: `天文台現正發出${names} ⚠️ 請留在安全室內，務必檢查房間窗戶已鎖緊防風雨撇入，並讓拖板遠離窗邊！`,
        expression: 'curious',
        quickAsk: '惡劣天氣睇房點安排？',
      });
    } else {
      queue.push({
        id: 'warn-general',
        category: 'warning',
        priority: 2,
        badge: '天文台即時提示',
        text: `天文台提示：${names}現正生效 🌦️ 出門記得留意天氣變化，離開房間前順手關好窗戶同電器呀！`,
        expression: 'curious',
        quickAsk: '未來幾日香港天氣點樣？',
      });
    }
  }

  // 2. 法定假期前後 & 重大節日祝福（優先匹配「當日生效」節日，其次才匹配「預告/收假」）
  const activeHoliday = HK_EVENTS.find((ev) => {
    const startDiff = diffDays(ev.date, isoDate);
    const endDiff = diffDays(ev.endDate || ev.date, isoDate);
    return startDiff <= 0 && endDiff >= 0;
  });

  if (activeHoliday) {
    queue.push({
      id: `hol-now-${activeHoliday.date}`,
      category: 'holiday',
      priority: 3,
      badge:
        activeHoliday.tone === 'festive'
          ? `🎊 ${activeHoliday.name}祝福`
          : `${activeHoliday.name}出行提示`,
      text: activeHoliday.dayOfText,
      expression: activeHoliday.tone === 'festive' ? 'celebration' : 'default',
      quickAsk: activeHoliday.quickAsk || '假期期間可以預約睇房嗎？',
    });
  } else {
    const upcomingHoliday = HK_EVENTS.find((ev) => {
      const startDiff = diffDays(ev.date, isoDate);
      return startDiff >= 1 && startDiff <= 3;
    });

    if (upcomingHoliday) {
      const startDiff = diffDays(upcomingHoliday.date, isoDate);
      const whenStr = startDiff === 1 ? '聽日' : `仲有 ${startDiff} 日`;
      const tip = upcomingHoliday.isLongBreak
        ? '如打算離港旅行或返鄉，離宿前記得鎖好門窗、關冷氣熱水爐同清走雪櫃易壞食物呀！'
        : upcomingHoliday.tone === 'festive'
        ? '預祝你節日愉快，記得提早安排好聚會同休息行程呀 ✨'
        : '放假外出請預留交通時間，出門前亦記得關妥房間窗戶。';
      queue.push({
        id: `hol-pre-${upcomingHoliday.date}`,
        category: 'holiday',
        priority: 4,
        badge: '節假日前夕提醒',
        text: `${whenStr}就係${upcomingHoliday.name}啦！${tip}`,
        expression: upcomingHoliday.tone === 'festive' ? 'celebration' : 'curious',
        quickAsk: upcomingHoliday.quickAsk || '離港放假房間要注意咩？',
      });
    } else {
      const justEndedHoliday = HK_EVENTS.find(
        (ev) => ev.type === 'statutory' && diffDays(ev.endDate || ev.date, isoDate) === -1
      );
      if (justEndedHoliday) {
        queue.push({
          id: `hol-post-${justEndedHoliday.date}`,
          category: 'holiday',
          priority: 7,
          badge: '收假打氣站',
          text: `${justEndedHoliday.name}完咗返學返工第一日，叉滿電未？飲杯熱飲提提神，Buddy 陪你一齊加油 ☕！`,
          expression: 'default',
        });
      }
    }
  }

  // 3. 即時與未來 3 日天氣日常活動提醒
  if (weather) {
    const f0 = weather.forecasts[0];
    const f1 = weather.forecasts[1];
    const rainyDays = weather.forecasts.filter(
      (f) => f.psr === '高' || f.psr === '中高' || /雨|雷暴/.test(f.desc)
    );

    if (rainyDays.length > 0) {
      const tomorrowRain = f0 && (f0.psr === '高' || f0.psr === '中高' || /雨/.test(f0.desc));
      queue.push({
        id: 'wx-rain-window',
        category: 'weather',
        priority: 5,
        badge: '出門帶遮 · 關窗提醒',
        text: tomorrowRain
          ? `預測短期內有雨（${f0.week}：${f0.desc}）☔ 出門返學或睇樓記得帶遮，離開房間千祈記得關好窗戶防雨水撇濕床鋪呀！`
          : `未來幾日（${rainyDays[0].week}起）轉為有雨 🌦️ 趁今日天氣尚可記得洗曬衣物，出門亦要養成關窗好習慣喔！`,
        expression: 'curious',
        quickAsk: '未來幾日香港天氣點樣？',
      });
    }

    const minUpcoming = weather.forecasts.reduce(
      (min, f) => Math.min(min, f.minTemp),
      weather.temp ?? 22
    );
    const drop = weather.temp !== null && f1 ? weather.temp - f1.minTemp : 0;

    if (minUpcoming <= 15 || drop >= 5) {
      queue.push({
        id: 'wx-cold',
        category: 'weather',
        priority: 5,
        badge: '降溫添衣提醒',
        text: `未來幾日最低氣溫約 ${minUpcoming}°C 🧥 早晚溫差較大，出門記得帶件保暖外套，夜晚訓覺小心著涼呀！`,
        expression: 'curious',
        quickAsk: '未來幾日香港天氣點樣？',
      });
    } else if ((weather.temp !== null && weather.temp >= 32) || (f0 && f0.maxTemp >= 33)) {
      queue.push({
        id: 'wx-hot',
        category: 'weather',
        priority: 6,
        badge: '防曬補水提醒',
        text: `天氣相當炎熱（最高約 ${f0?.maxTemp ?? weather.temp}°C）☀️ 出門睇樓或返學記得搽防曬同多飲水呀！`,
        expression: 'default',
      });
    }

    if (weather.humidity !== null && weather.humidity >= 88) {
      queue.push({
        id: 'wx-humid',
        category: 'weather',
        priority: 6,
        badge: '回南天抽濕貼士',
        text: `今日香港濕度高達 ${weather.humidity}% 💧 記得關緊向南窗戶並開抽濕或冷氣 Dry Mode，防地板濕滑同衣物發霉！`,
        expression: 'curious',
      });
    } else if (weather.humidity !== null && weather.humidity <= 52) {
      queue.push({
        id: 'wx-dry',
        category: 'weather',
        priority: 8,
        badge: '乾燥補水貼士',
        text: `現時空氣較乾燥（濕度 ${weather.humidity}%），記得多飲溫水潤喉，出門前亦請確認關妥房間電器電源。`,
        expression: 'default',
      });
    }
  }

  // 4. 香港高校學期與 2027 搵房季關懷
  if ((month === 12 && day >= 10) || (month === 1 && day <= 7)) {
    queue.push({
      id: 'school-winter-break',
      category: 'school',
      priority: 6,
      badge: `${displayYear} 寒假與早鳥鎖房`,
      text: `踏入寒假同跨年季 🎓 如返鄉或去旅行超過一星期，離宿前記得倒清廚餘、關緊門窗水電；搵 ${displayYear} 春季／秋季直營靚房亦歡迎隨時問我！`,
      expression: 'celebration',
      quickAsk: `查詢 ${displayYear} 最新可預訂房源`,
    });
  } else if (month === 1 && day >= 8 && day <= 22) {
    queue.push({
      id: 'school-sem2',
      category: 'school',
      priority: 6,
      badge: `${displayYear} Sem 2 開學打氣`,
      text: `歡迎返港迎接 ${displayYear} Semester 2 新學期 📚！祝各位同學 Add/Drop 順利、新一年 GPA 爆燈！`,
      expression: 'celebration',
    });
  } else if ((month === 4 && day >= 20) || (month === 5 && day <= 18)) {
    queue.push({
      id: 'school-finals',
      category: 'school',
      priority: 6,
      badge: 'Final 衝刺加油',
      text: '正值大學 Final Exam 溫書期 ✍️ 捱夜溫書記得注意作息同補充營養，Buddy 祝你科科過關攞靚 Grade！',
      expression: 'default',
    });
  } else if ((month === 5 && day >= 19) || month === 6 || month === 7 || (month === 8 && day <= 15)) {
    queue.push({
      id: 'school-summer',
      category: 'school',
      priority: 6,
      badge: `${displayYear} 暑期及新生搵房季`,
      text: `${displayYear} 9 月入學搵房旺季到啦 🏠 熱門大學圈直營房源流轉好快，睇啱心水屋苑記得提早同我預約線上或實地睇房！`,
      expression: 'curious',
      quickAsk: '推薦近大學的房源',
    });
  } else if ((month === 8 && day >= 16) || (month === 9 && day <= 12)) {
    queue.push({
      id: 'school-welcome',
      category: 'school',
      priority: 6,
      badge: `${displayYear} 新生開學迎新季`,
      text: `歡迎來到香港展開 ${displayYear} 新學年 🎉 初到香港記得盡快辦理身份證同學生八達通，有任何住宿生活問題隨時點我幫手！`,
      expression: 'celebration',
    });
  }

  // 5. 早午晚時段日常問候（全天候保底）
  const tempInfo =
    weather?.temp !== null && weather?.temp !== undefined ? `（香港現時 ${weather.temp}°C）` : '';

  if (hour >= 6 && hour < 12) {
    queue.push({
      id: 'greet-morning',
      category: 'greeting',
      priority: 9,
      badge: '早安問候',
      text: `早晨呀${tempInfo} ☀️ 食咗早餐未？今日無論返學返工定係睇緊 ${displayYear} 香港理想新居，祝你精神奕奕、順順利利！`,
      expression: 'default',
    });
  } else if (hour >= 12 && hour < 18) {
    queue.push({
      id: 'greet-afternoon',
      category: 'greeting',
      priority: 9,
      badge: '午安問候',
      text: `午安呀${tempInfo} 🧡 歡迎來到佳寓 PrimeLiving！想搵 ${displayYear} 近邊間大學或者港鐵站嘅房源？隨時點我幫你篩選～`,
      expression: 'default',
    });
  } else if (hour >= 18 && hour < 23) {
    queue.push({
      id: 'greet-evening',
      category: 'greeting',
      priority: 9,
      badge: '晚安問候',
      text: `晚上好${tempInfo} 🌙 忙完一日辛苦晒啦！慢慢睇下我哋嘅生活圈百科同 ${displayYear} 精選靚房，有問題隨時問我喔～`,
      expression: 'default',
    });
  } else {
    queue.push({
      id: 'greet-night',
      category: 'greeting',
      priority: 9,
      badge: '深夜溫馨關懷',
      text: `夜深啦${tempInfo} 🌟 仲未訓呀？睇完心水房源記得早啲休息養足精神，聽日再預約我哋管家帶你睇樓啦！`,
      expression: 'default',
    });
  }

  return queue.sort((a, b) => a.priority - b.priority);
}

// ============================================================================
// 5. 對話視窗本地智能回覆引擎（支援 2027 新年祝福、早鳥預訂、天氣與離港清單）
// ============================================================================
export function generateBuddySmartReply(
  userText: string,
  pathname: string,
  weather: HKWeatherSnapshot | null
): { reply: string; expression: 'default' | 'curious' | 'celebration' | 'confused' } {
  const q = userText.trim().toLowerCase();

  // 0) 2027 元旦 / 新年祝福與 2027 房源預訂查詢
  if (/新年|元旦|跨年|恭喜發財|利是|紅包|happy new year/.test(q) && !/房|租|預訂/.test(q)) {
    return {
      expression: 'celebration',
      reply:
        '🎊 2027 元旦及新年快樂！Buddy 祝你新一年身體健康、萬事勝意、在香港學業同事業都步步高陞 🧧✨\n\n佳寓 2027 全新學年及年度直營房源已經開放早鳥諮詢，想搵邊間大學或港鐵沿線隨時同我講！',
    };
  }

  if (/2027/.test(q) && /房|租|預訂|預定|入學|早鳥|幾時|開放/.test(q)) {
    return {
      expression: 'celebration',
      reply:
        '🏠 2027 全新年度／秋季入學直營房源現已開放早鳥預訂與候補鎖位！\n• 熱門大學圈：大圍／沙田／火炭／大埔／紅磡（東鐵線直達中大、城大、浸大、教大、理大）\n• 官方直營零中介費：傢俬家電齊全、包 Wi-Fi 及每月至少 4 次公共空間清潔\n• 電子簽約保障：支援手機遠距簽署雙語正式許用協議並上傳入數紙鎖位\n\n你可以前往「2027 精選房源」挑選，或點擊右上角「預約諮詢」由專屬管家發送實拍影片！',
    };
  }

  // 1) 天氣、帶傘、關窗相關提問
  if (/天氣|氣溫|幾度|落雨|下雨|帶遮|帶傘|關窗|濕度|颱風|風球/.test(q)) {
    if (weather && weather.temp !== null) {
      const warnPart =
        weather.activeWarnings.length > 0
          ? `⚠️ 現正生效警告：${weather.activeWarnings.join('、')}。\n`
          : '';
      const fLines = weather.forecasts
        .map((f) => `• ${f.dateStr}(${f.week})：${f.minTemp}–${f.maxTemp}°C，降雨率${f.psr}（${f.desc}）`)
        .join('\n');
      return {
        expression: 'curious',
        reply: `${warnPart}香港現時氣溫 ${weather.temp}°C${
          weather.humidity !== null ? `、相對濕度 ${weather.humidity}%` : ''
        }。\n\n📅 未來 3 日天文台預報：\n${fLines}\n\n💡 Buddy 小貼士：出門睇房或返學前，記得順手關好房間窗戶同冷氣電源呀！`,
      };
    }
    return {
      expression: 'default',
      reply: '香港近期早晚溫差較大且偶有陣雨，出門記得帶備雨具同薄外套，離開房間前亦務必關緊窗戶呀 🌦️',
    };
  }

  // 2) 假期、寒暑假離港房間安全清單
  if (/假期|放假|寒假|暑假|離港|返鄉|旅行|注意咩|關電/.test(q)) {
    return {
      expression: 'curious',
      reply:
        '長假或寒暑假離港前，記得做好呢 4 步安心清單 ✅：\n1️⃣ 鎖緊房間窗戶及大門（防突發暴雨撇入室內）\n2️⃣ 關閉冷氣、熱水爐及拔除非必要拖板電源\n3️⃣ 清空雪櫃內易過期食物並將廚餘倒至樓層垃圾房（防潮濕生蟲）\n4️⃣ 如離港超過 1 個月，記得微信通知專屬管家幫手留意單位安全！\n\n元旦及新年假期期間我哋線上客服亦照常接受 2027 預約睇房諮詢喔 🧡',
    };
  }

  // 3) 租金、水電網、押金、拎包入住 FAQ
  if (/水電|包唔包|押金|按金|拎包|傢俬|家具|清潔|管理費/.test(q)) {
    return {
      expression: 'default',
      reply:
        '佳寓官方直營房源全部支援「拎包入住」🏠：\n• 配備齊全傢俬家電（床、書桌、衣櫃、冷氣、洗衣機、雪櫃及免費 Wi-Fi）\n• 每月至少 4 次公共空間專業上門清潔\n• 標準押金為 2 個月；屋苑管理費及差餉由業主承擔，水電煤設有清晰透明包乾補貼機制！想了解邊個屋苑嘅 2027 具體報價？',
    };
  }

  // 4) 大學通勤與選房推薦
  if (/中大|教大|城大|浸大|理大|港大|科|大學|推薦|預算|空房/.test(q)) {
    return {
      expression: 'celebration',
      reply:
        '幫你快速配對 2027 熱門大學生活圈 🚇：\n• 中大 / 城大 / 浸大：首選【大圍名城 / 柏傲莊】或【沙田 / 火炭御龍山】\n• 教大 / 中大：高性價比首選【大埔太湖花園 / 大埔中心 / 新達廣場】\n• 理大 / 城大：【紅磡曦匯】及東鐵沿線直達\n\n你可以直接去「精選房源」按大學篩選，或者留低預算同起租期，管家即刻發實拍影片俾你！',
    };
  }

  // 5) 預約看房、簽約、付款、報修
  if (/預約|看房|睇房|睇樓|簽約|合約|流程|付款|帳單|維修|報修|客服/.test(q)) {
    return {
      expression: 'default',
      reply:
        '你可以透過頁面右上角「預約諮詢」聯絡真人專屬管家（支援實地睇樓、高清視訊睇房及手機線上簽署雙語正式許用協議）✨ 如你係現有住戶需要查閱電子合約、帳單或報修，可點擊導航欄「租客入口」登入辦理！',
    };
  }

  // 6) 異常或感謝情緒識別
  if (/錯|失敗|問題|怪|不能/.test(q)) {
    return {
      expression: 'confused',
      reply: '咦？好像遇到一點狀況，別擔心！請告訴我具體細節，或者點擊右上角「預約諮詢」聯絡真人客服馬上幫您排查 🔍',
    };
  }
  if (/謝|讚|好|成功|完成|早安|午安|晚安|早晨|哈囉|hi|hello/.test(q)) {
    return {
      expression: 'celebration',
      reply: '太棒啦！祝你 2027 順心愉快，很高興能陪你喺香港生活同搵理想新居 🎉 有任何天氣、生活或租房問題隨時再點我喔！',
    };
  }

  return {
    expression: 'default',
    reply: `收到關於「${userText}」的查詢！我已記下您目前瀏覽的頁面 (${pathname})，您可以點選下方快捷問題，或直接點擊右上角「預約諮詢」由真人專屬管家一對一為您解答 🏠`,
  };
}
