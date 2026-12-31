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
const HKO_TTL
