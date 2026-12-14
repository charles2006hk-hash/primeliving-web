/**
 * 官網首頁 Buddy 智能關懷引擎
 * 功能：整合香港天文台 (HKO) 即時/未來預報、2026-2027 香港法定假期、傳統節慶、高校學期作息及時段問候
 * 安全與效能：免 API Key（零洩露風險）、強制鎖定 Asia/Hong_Kong 時區、內建 sessionStorage 15 分鐘快取與 5 秒超時保護
 */

export type BuddyCategory =
  | 'warning'   // 惡劣天氣警告（最高優先級）
  | 'weather'   // 即時與未來幾天天氣生活提醒（帶傘、關窗、抽濕、添衣）
  | 'holiday'   // 法定假期前後提醒 & 重大節日祝福
  | 'school'    // 香港高校學期、Final 考試、寒暑假離港/開學關懷
  | 'greeting'  // 早午晚時段日常問候
  | 'browsing'; // 瀏覽停留關懷

export interface BuddyMessage {
  id: string;
  category: BuddyCategory;
  priority: number; // 數字越小優先級越高 (0 = 緊急置頂)
  badge: string;    // 氣泡頂部小標籤
  text: string;     // 關懷主文案
  ctaText?: string; // 可選行動按鈕文字
  ctaHref?: string; // 可選行動按鈕連結
}

export interface DayForecastSummary {
  dateStr: string;  // MM/DD
  week: string;     // 星期幾
  minTemp: number;
  maxTemp: number;
  psr: string;      // 降雨概率：低 / 中低 / 中 / 中高 / 高
  desc: string;
}

export interface HKWeatherSnapshot {
  temp: number | null;
  humidity: number | null;
  activeWarnings: string[];
  warningCodes: string[];
  forecasts: DayForecastSummary[]; // 未來 3 天預報摘要
  updatedAt: number;
}

// ============================================================================
// 1. 香港時間工具（強制鎖定 UTC+8，避免海外或內地訪客跨時區日期偏移）
// ============================================================================
function getHKDateParts(now = new Date()) {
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

/** 計算目標 YYYY-MM-DD 與今日（香港日期）相差天數：正數代表未來，0 代表今天，負數代表剛過去 */
function diffDaysFromToday(targetIso: string, todayIso: string): number {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [cy, cm, cd] = todayIso.split('-').map(Number);
  const tUtc = Date.UTC(ty, tm - 1, td);
  const cUtc = Date.UTC(cy, cm - 1, cd);
  return Math.round((tUtc - cUtc) / 86_400_000);
}

// ============================================================================
// 2. 2026-2027 香港法定公眾假期與重大節慶日曆
//    區分 festive（喜慶祝福）與 solemn（清明/重陽追思節日，只提醒出行與關窗，絕不說「快樂」）
// ============================================================================
interface CalendarEvent {
  date: string;       // YYYY-MM-DD（連假以首日為基準，搭配 endDate）
  endDate?: string;   // 連假結束日
  name: string;
  type: 'statutory' | 'festival';
  tone: 'festive' | 'solemn';
  isLongBreak?: boolean; // 是否為 3 日或以上連假（觸發離宿關窗關電提醒）
  dayOfGreeting: string;
}

const HK_CALENDAR_EVENTS: CalendarEvent[] = [
  // --- 2026 年底 ---
  {
    date: '2026-12-22',
    name: '冬至',
    type: 'festival',
    tone: 'festive',
    dayOfGreeting: '今日係冬至，「冬大過年」！無論同屋企人定室友一齊，記得食碗熱湯圓或者團圓飯暖下身呀！',
  },
  {
    date: '2026-12-24',
    name: '平安夜',
    type: 'festival',
    tone: 'festive',
    dayOfGreeting: '今晚係平安夜！出門睇燈飾或者倒數記得著夠衫，返到公寓注意放輕腳步照顧早睡嘅室友呀～',
  },
  {
    date: '2026-12-25',
    endDate: '2026-12-26',
    name: '聖誕節假期',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfGreeting: 'Merry Christmas 聖誕快樂！祝你喺香港度過一個溫暖開心嘅聖誕假期！',
  },
  {
    date: '2026-12-31',
    name: '除夕跨年夜',
    type: 'festival',
    tone: 'festive',
    dayOfGreeting: '今晚就係跨年夜啦！去維港睇煙花人多擠迫，記得保管好隨身財物，預祝新一年順順利利！',
  },

  // --- 2027 全年（對齊香港政府公眾假期） ---
  {
    date: '2027-01-01',
    endDate: '2027-01-03',
    name: '元旦連假',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfGreeting: '2027 新年快樂！新一年佳寓繼續陪你喺香港安心生活、學業事業步步高陞！',
  },
  {
    date: '2027-02-05',
    name: '農曆年廿九除夕',
    type: 'festival',
    tone: 'festive',
    dayOfGreeting: '今日係年廿九團年日！如果返鄉過年離開公寓，出門前務必確認鎖好門窗、關晒冷氣同非必要電源呀！',
  },
  {
    date: '2027-02-06',
    endDate: '2027-02-09',
    name: '農曆新年假期',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfGreeting: '恭喜發財！祝你羊年大吉、身體健康、學業進步、萬事勝意！',
  },
  {
    date: '2027-02-14',
    name: '情人節',
    type: 'festival',
    tone: 'festive',
    dayOfGreeting: '情人節快樂！祝你今日甜甜蜜蜜，擁有好心情！',
  },
  {
    date: '2027-02-20',
    name: '元宵節',
    type: 'festival',
    tone: 'festive',
    dayOfGreeting: '元宵節快樂！今晚記得食碗湯圓，祝新學期同工作都圓圓滿滿！',
  },
  {
    date: '2027-03-26',
    endDate: '2027-03-29',
    name: '復活節長假',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfGreeting: '復活節假期愉快！難得四日連假，好好放鬆叉足電！',
  },
  {
    date: '2027-04-05',
    name: '清明節',
    type: 'statutory',
    tone: 'solemn',
    isLongBreak: true,
    dayOfGreeting: '今日係清明節公眾假期，外出掃墓或郊遊人流較多，請預留交通時間，出門前亦記得關好房間門窗呀。',
  },
  {
    date: '2027-05-01',
    name: '勞動節',
    type: 'statutory',
    tone: 'festive',
    dayOfGreeting: '五一勞動節假期愉快！平日忙於返工返學辛苦晒，今日好好休息一下啦！',
  },
  {
    date: '2027-05-09',
    name: '母親節',
    type: 'festival',
    tone: 'festive',
    dayOfGreeting: '今日係母親節！就算喺香港讀書或工作幾忙，都記得打個電話或者發個訊息同媽媽講聲母親節快樂呀！',
  },
  {
    date: '2027-05-13',
    name: '佛誕假期',
    type: 'statutory',
    tone: 'festive',
    dayOfGreeting: '今日係佛誕公眾假期（亦係長洲太平清醮）！如去離島睇飄色搶包山，記得提早搭船同做好防曬補水呀！',
  },
  {
    date: '2027-06-09',
    name: '端午節',
    type: 'statutory',
    tone: 'festive',
    dayOfGreeting: '端午安康！今日放假去睇龍舟或者留喺屋企食糉之餘，天氣炎熱記得多飲水防中暑呀！',
  },
  {
    date: '2027-06-20',
    name: '父親節',
    type: 'festival',
    tone: 'festive',
    dayOfGreeting: '今日係父親節！記得抽空問候一下屋企人，同爸爸講聲父親節快樂呀！',
  },
  {
    date: '2027-07-01',
    name: '特區成立紀念日',
    type: 'statutory',
    tone: 'festive',
    dayOfGreeting: '七一公眾假期愉快！祝你有個輕鬆寫意嘅休息日！',
  },
  {
    date: '2027-09-15',
    endDate: '2027-09-16',
    name: '中秋節',
    type: 'statutory',
    tone: 'festive',
    dayOfGreeting: '中秋節快樂！人月兩團圓，食月餅賞月之餘，如喺香港獨自求學打拼，佳寓就係你最溫暖嘅港灣！',
  },
  {
    date: '2027-10-01',
    endDate: '2027-10-03',
    name: '國慶日連假',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfGreeting: '十一國慶連假愉快！秋高氣爽最適合出門走走，享受美好長週末！',
  },
  {
    date: '2027-10-08',
    endDate: '2027-10-10',
    name: '重陽節連假',
    type: 'statutory',
    tone: 'solemn',
    isLongBreak: true,
    dayOfGreeting: '今日係重陽節公眾假期，秋高氣爽適合登高行山；山野風大乾燥記得帶夠飲用水，離開公寓前亦請關妥門窗電源。',
  },
  {
    date: '2027-12-22',
    name: '冬至',
    type: 'festival',
    tone: 'festive',
    dayOfGreeting: '冬至快樂！「冬大過年」，今晚記得早啲收工收學食餐暖笠笠嘅團圓飯！',
  },
  {
    date: '2027-12-25',
    endDate: '2027-12-27',
    name: '聖誕節長假',
    type: 'statutory',
    tone: 'festive',
    isLongBreak: true,
    dayOfGreeting: 'Merry Christmas 聖誕快樂！祝你有個溫馨難忘嘅聖誕長週末！',
  },
];

// ============================================================================
// 3. 香港天文台 (HKO) 開放數據抓取與 15 分鐘前端快取
// ============================================================================
const WEATHER_CACHE_KEY = 'pl_buddy_hko_weather_v1';
const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000; // 15 分鐘快取

async function fetchWithTimeout(url: string, timeoutMs = 5000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHKWeatherSnapshot(): Promise<HKWeatherSnapshot | null> {
  if (typeof window === 'undefined') return null;

  // 1. 優先讀取 sessionStorage 快取，減少 API 呼叫並加速首頁切換
  try {
    const raw = sessionStorage.getItem(WEATHER_CACHE_KEY);
    if (raw) {
      const cached: HKWeatherSnapshot = JSON.parse(raw);
      if (Date.now() - cached.updatedAt < WEATHER_CACHE_TTL_MS) {
        return cached;
      }
    }
  } catch {
    // 忽略隱私模式 storage 讀取限制
  }

  // 2. 並行拉取天文台即時報告 (rhrread)、警告摘要 (warnsum) 與九天預報 (fnd)
  try {
    const base = 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php';
    const [rhrRes, warnRes, fndRes] = await Promise.allSettled([
      fetchWithTimeout(`${base}?dataType=rhrread&lang=tc`),
      fetchWithTimeout(`${base}?dataType=warnsum&lang=tc`),
      fetchWithTimeout(`${base}?dataType=fnd&lang=tc`),
    ]);

    let temp: number | null = null;
    let humidity: number | null = null;

    if (rhrRes.status === 'fulfilled' && rhrRes.value) {
      const tList = rhrRes.value?.temperature?.data;
      if (Array.isArray(tList) && tList.length > 0) {
        const hkoStation = tList.find((d: any) => d.place === '香港天文台') || tList[0];
        if (typeof hkoStation?.value === 'number') temp = hkoStation.value;
      }
      const hList = rhrRes.value?.humidity?.data;
      if (Array.isArray(hList) && hList.length > 0 && typeof hList[0]?.value === 'number') {
        humidity = hList[0].value;
      }
    }

    const activeWarnings: string[] = [];
    const warningCodes: string[] = [];
    if (warnRes.status === 'fulfilled' && warnRes.value && typeof warnRes.value === 'object') {
      Object.values(warnRes.value).forEach((w: any) => {
        // 過濾已取消 (CANCEL) 之過期信號
        if (w && w.name && w.actionCode !== 'CANCEL') {
          activeWarnings.push(w.subtype ? `${w.name} (${w.subtype})` : w.name);
          if (w.code) warningCodes.push(String(w.code));
        }
      });
    }

    const forecasts: DayForecastSummary[] = [];
    if (fndRes.status === 'fulfilled' && Array.isArray(fndRes.value?.weatherForecast)) {
      fndRes.value.weatherForecast.slice(0, 3).forEach((item: any) => {
        const rawDate = String(item.forecastDate || '');
        const dateStr =
          rawDate.length === 8 ? `${rawDate.slice(4, 6)}/${rawDate.slice(6, 8)}` : rawDate;
        forecasts.push({
          dateStr,
          week: item.week || '',
          minTemp: Number(item.forecastMintemp?.value ?? 20),
          maxTemp: Number(item.forecastMaxtemp?.value ?? 25),
          psr: String(item.PSR || '低'),
          desc: String(item.forecastWeather || ''),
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
      sessionStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(snapshot));
    } catch {
      // 忽略寫入限制
    }
    return snapshot;
  } catch {
    return null;
  }
}

// ============================================================================
// 4. 核心關懷訊息生成器（融合天氣、節假日、學校假期與時段）
// ============================================================================
export function buildSmartBuddyMessages(
  weather: HKWeatherSnapshot | null,
  customAnnouncement?: string | null
): BuddyMessage[] {
  const { month, day, hour, isoDate } = getHKDateParts();
  const list: BuddyMessage[] = [];

  // --- [可選] 後台管理員置頂公告 ---
  if (customAnnouncement?.trim()) {
    list.push({
      id: 'admin-broadcast',
      category: 'warning',
      priority: 0,
      badge: '佳寓特別提醒',
      text: customAnnouncement.trim(),
    });
  }

  // --- A. 惡劣天氣即時警告（P0 最高優先級） ---
  if (weather && weather.activeWarnings.length > 0) {
    const codes = weather.warningCodes.join(',');
    const names = weather.activeWarnings.join('、');

    if (/TC8|TC9|TC10/.test(codes)) {
      list.push({
        id: 'warn-typhoon-high',
        category: 'warning',
        priority: 1,
        badge: '颱風安全警報',
        text: `天文台現正發出${names}！請留在室內安全地方，切勿靠近窗戶，並確認房間窗門已鎖緊及遠離拖板電源。`,
      });
    } else if (/WRAINR|WRAINB/.test(codes)) {
      list.push({
        id: 'warn-rain-severe',
        category: 'warning',
        priority: 1,
        badge: '暴雨安全提醒',
        text: `${names}現正生效！路面可能有水浸或交通延誤，請暫留安全室內，並記得檢查房間窗戶是否已關緊防雨水撇入。`,
      });
    } else if (/TC1|TC3|WRAINA|WTS/.test(codes)) {
      list.push({
        id: 'warn-rain-wind',
        category: 'warning',
        priority: 2,
        badge: '天文台天氣提醒',
        text: `現正生效：${names}。出門記得帶備雨具，離開公寓前務必順手關好窗戶呀！`,
      });
    } else {
      list.push({
        id: 'warn-general',
        category: 'warning',
        priority: 3,
        badge: '今日天氣提示',
        text: `天文台提示：${names}現正生效。出門返學或睇樓記得留意最新天氣變化，照顧好自己呀！`,
      });
    }
  }

  // --- B. 法定假期前後 & 重大節日祝福（P1） ---
  for (const ev of HK_CALENDAR_EVENTS) {
    const startDiff = diffDaysFromToday(ev.date, isoDate);
    const endIso = ev.endDate || ev.date;
    const endDiff = diffDaysFromToday(endIso, isoDate);

    // 1) 節假日當天（或連假期間）
    if (startDiff <= 0 && endDiff >= 0) {
      list.push({
        id: `hol-day-${ev.date}`,
        category: 'holiday',
        priority: 4,
        badge: ev.tone === 'festive' ? `${ev.name}祝福` : `${ev.name}溫馨提示`,
        text: ev.dayOfGreeting,
      });
      break;
    }

    // 2) 法定假期／長假前 1~3 天：出遊與離宿安全提醒
    if (startDiff >= 1 && startDiff <= 3) {
      const daysLabel = startDiff === 1 ? '聽日' : `仲有 ${startDiff} 日`;
      const travelTip = ev.isLongBreak
        ? '如果打算離港去旅行或返鄉，出門前記得關緊門窗、關晒冷氣同非必要電源，並清走雪櫃易壞食物呀！'
        : ev.tone === 'festive'
        ? '預祝你節日愉快，記得提早安排好假期行程呀！'
        : '放假外出記得留意交通安排，出門前順手關好房間窗戶同電器呀。';

      list.push({
        id: `hol-pre-${ev.date}`,
        category: 'holiday',
        priority: 5,
        badge: '假期前夕提醒',
        text: `${daysLabel}就係${ev.name}啦！${travelTip}`,
      });
      break;
    }

    // 3) 連假結束後第 1 天：收假返學／返工打氣
    if (endDiff === -1 && ev.type === 'statutory') {
      list.push({
        id: `hol-post-${ev.date}`,
        category: 'holiday',
        priority: 7,
        badge: '收假加油站',
        text: `${ev.name}完咗返學返工第一日，叉滿電未？飲杯咖啡提提神，新一個週期一齊加油！`,
      });
      break;
    }
  }

  // --- C. 即時溫濕度與未來 3 天天氣生活關懷（P2） ---
  if (weather) {
    const f0 = weather.forecasts[0];
    const f1 = weather.forecasts[1];
    const rainyDays = weather.forecasts.filter(
      (f) => f.psr === '高' || f.psr === '中高' || /雨|雷暴/.test(f.desc)
    );

    // 1) 降雨預警：提醒帶傘 + 關窗防撇雨
    if (rainyDays.length > 0) {
      const isTomorrowRain = f0 && (f0.psr === '高' || f0.psr === '中高' || /雨/.test(f0.desc));
      list.push({
        id: 'wx-rain-window',
        category: 'weather',
        priority: 6,
        badge: '出門帶傘 · 關窗提醒',
        text: isTomorrowRain
          ? `天文台預測短期內有雨（${f0.week}：${f0.desc}）。出門記得帶把遮，離開房間前千祈記得關好窗戶，免得雨水撇入整濕床鋪呀！`
          : `未來幾日（${rainyDays[0].week}起）天氣轉為有雨，呢兩日趁好天可以洗曬衣物，出門亦記得留意關窗呀！`,
      });
    }

    // 2) 未來幾天氣溫急降或寒冷提醒
    const minUpcoming = weather.forecasts.reduce(
      (min, f) => Math.min(min, f.minTemp),
      weather.temp ?? 25
    );
    const tempDrop =
      weather.temp !== null && f1 ? weather.temp - f1.minTemp : 0;

    if (minUpcoming <= 14 || tempDrop >= 5) {
      list.push({
        id: 'wx-cold-care',
        category: 'weather',
        priority: 6,
        badge: '降溫保暖提醒',
        text: `未來幾日氣溫會降至約 ${minUpcoming}°C，早晚溫差大！出門記得帶件保暖外套，夜晚訓覺小心著涼呀。`,
      });
    } else if ((weather.temp !== null && weather.temp >= 32) || (f0 && f0.maxTemp >= 33)) {
      list.push({
        id: 'wx-hot-care',
        category: 'weather',
        priority: 8,
        badge: '防曬補水提醒',
        text: `今日天氣相當炎熱（最高約 ${f0?.maxTemp ?? weather.temp}°C），出門睇樓或返學記得做好防曬同多飲水！`,
      });
    }

    // 3) 香港特色濕度提醒：回南天抽濕 vs 秋冬乾燥防火
    if (weather.humidity !== null && weather.humidity >= 88) {
      list.push({
        id: 'wx-humid-care',
        category: 'weather',
        priority: 8,
        badge: '潮濕防霉貼士',
        text: `今日相對濕度高達 ${weather.humidity}%！建議關緊向南窗戶並開抽濕或冷氣除濕模式，防地板濕滑同衣物發霉呀。`,
      });
    } else if (weather.humidity !== null && weather.humidity <= 50) {
      list.push({
        id: 'wx-dry-care',
        category: 'weather',
        priority: 9,
        badge: '乾燥補水貼士',
        text: `現時空氣比較乾燥（濕度 ${weather.humidity}%），記得多飲溫水潤喉護膚，離開房間亦請關妥電器電源。`,
      });
    }
  }

  // --- D. 香港高校學期與學校假期前後關懷（P3） ---
  if ((month === 12 && day >= 10) || (month === 1 && day <= 7)) {
    list.push({
      id: 'school-winter-break',
      category: 'school',
      priority: 8,
      badge: '大學寒假貼士',
      text: '踏入大學寒假季，恭喜考完 Final 嘅同學！如寒假返內地或去旅行，離宿前請倒清廚餘防蟲、關妥水電門窗；想搵春季學期靚房亦歡迎隨時諮詢我哋！',
      ctaText: '預約睇房諮詢',
      ctaHref: '#contact',
    });
  } else if (month === 1 && day >= 8 && day <= 22) {
    list.push({
      id: 'school-sem2-start',
      category: 'school',
      priority: 8,
      badge: 'Sem 2 開學打氣',
      text: '歡迎返港迎接 Semester 2 新學期！祝各位同學新學期選科順利、GPA 爆燈！',
    });
  } else if ((month === 4 && day >= 20) || (month === 5 && day <= 18)) {
    list.push({
      id: 'school-spring-finals',
      category: 'school',
      priority: 8,
      badge: 'Final 溫書加油',
      text: '正值大學 Final Exam 衝刺期，溫書還溫書，記得保持作息同營養均衡，佳寓祝你科科過關攞靚 Grade！',
    });
  } else if ((month === 5 && day >= 19) || month === 6 || month === 7 || (month === 8 && day <= 15)) {
    list.push({
      id: 'school-summer-intake',
      category: 'school',
      priority: 8,
      badge: '暑期與新生搵房季',
      text: '暑假同秋季入學搵房旺季到啦！熱門大學生活圈房源流轉快，睇啱心水房型記得提早預約視訊或實地睇樓呀！',
      ctaText: '瀏覽精選房源',
      ctaHref: '#properties',
    });
  } else if ((month === 8 && day >= 16) || (month === 9 && day <= 12)) {
    list.push({
      id: 'school-sem1-welcome',
      category: 'school',
      priority: 8,
      badge: '開學迎新季',
      text: '歡迎來到香港展開新學年！初到貴境記得盡快辦理香港身份證同學生八達通，有任何住宿疑問隨時搵佳寓團隊幫手！',
    });
  }

  // --- E. 全天候時段日常問候（保底問候，確保任何時刻皆有溫度） ---
  const tempTag = weather?.temp !== null && weather?.temp !== undefined ? `（香港現時 ${weather.temp}°C）` : '';
  if (hour >= 6 && hour < 12) {
    list.push({
      id: 'greet-morning',
      category: 'greeting',
      priority: 10,
      badge: '早安問候',
      text: `早晨呀${tempTag}！食咗早餐未？今日無論返學、返工定係搵緊香港理想新居，祝你精神奕奕、順順利利！`,
    });
  } else if (hour >= 12 && hour < 18) {
    list.push({
      id: 'greet-afternoon',
      category: 'greeting',
      priority: 10,
      badge: '午安問候',
      text: `午安呀${tempTag}！歡迎來到佳寓 PrimeLiving，慢慢睇下邊個大學或通勤生活圈最啱你心水，有需要隨時叫我！`,
    });
  } else if (hour >= 18 && hour < 23) {
    list.push({
      id: 'greet-evening',
      category: 'greeting',
      priority: 10,
      badge: '晚安問候',
      text: `晚上好${tempTag}！忙完一日辛苦晒啦，放慢腳步輕鬆瀏覽下我哋嘅星級理想家啦～`,
    });
  } else {
    list.push({
      id: 'greet-latenight',
      category: 'greeting',
      priority: 10,
      badge: '深夜溫馨關懷',
      text: `夜深啦${tempTag}，仲未訓呀？睇完心水房源記得早啲休息養足精神，聽日再預約我哋專人帶你睇樓啦！`,
    });
  }

  return list.sort((a, b) => a.priority - b.priority);
}
