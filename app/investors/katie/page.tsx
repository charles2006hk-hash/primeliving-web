"use client";

/**
 * Katie — Macquarie Park 學生共居試點
 * 放置位置：app/investors/katie/page.tsx（App Router）
 * 自包含：只用 react，CSS 全部 scoped 喺 .katie-mq 之下，唔依賴 Tailwind。
 * 數據查閱日期：2026-12-09。金額全部 AUD。盤源係 asking rent，唔係成交價。
 */

import { useMemo, useState } from "react";

/* ---------------- 資料（2026-12-09 查閱） ---------------- */

type Listing = {
  area: string;
  name: string;
  type: string;
  beds: string;
  rent: number;
  perRoom: number;
  note: string;
  url: string;
};

const LISTINGS: Listing[] = [
  { area: "Macquarie Park", name: "1608/3 Mooltan Avenue", type: "公寓 strata", beds: "3房2浴", rent: 1150, perRoom: 383, note: "2026-12-17 可入住；距大學約700m（盤源描述）", url: "https://www.domain.com.au/1608-3-mooltan-avenue-macquarie-park-nsw-2113-17327733" },
  { area: "Macquarie Park", name: "7/2 Durham Close", type: "Townhouse", beds: "3房1浴", rent: 900, perRoom: 300, note: "6或12個月租期；1浴係硬傷", url: "https://www.domain.com.au/7-2-durham-close-macquarie-park-nsw-2113-18374822" },
  { area: "Macquarie Park", name: "1301/9 Peach Tree Road", type: "公寓 strata", beds: "3房2浴", rent: 1200, perRoom: 400, note: "2026-12-07 可入住", url: "https://www.domain.com.au/1301-9-peach-tree-road-macquarie-park-nsw-2113-17567078" },
  { area: "Macquarie Park", name: "1908/3 Mooltan Avenue", type: "公寓 strata", beds: "3房2浴", rent: 1200, perRoom: 400, note: "2026-12-21 可入住", url: "https://www.domain.com.au/1908-3-mooltan-avenue-macquarie-park-nsw-2113-17270610" },
  { area: "Macquarie Park", name: "1/2 Carlisle Close", type: "公寓 strata", beds: "3房2浴", rent: 950, perRoom: 317, note: "即時可入住，盤源寫 one week free rent", url: "https://www.domain.com.au/1-2-carlisle-close-macquarie-park-nsw-2113-18291155" },
  { area: "Macquarie Park", name: "605D/101 Waterloo Road", type: "公寓 strata", beds: "3房", rent: 1290, perRoom: 430, note: "即時可入住；每房成本已高過目標房租", url: "https://www.domain.com.au/605d-101-waterloo-road-macquarie-park-nsw-2113-18417474" },
  { area: "Macquarie Park", name: "105/159 Epping Road", type: "公寓 strata", beds: "2房+書房", rent: 1100, perRoom: 367, note: "書房有門有窗、盤源稱可作第三房——要實地核實，唔好當真睡房", url: "https://www.domain.com.au/105-159-epping-road-macquarie-park-nsw-2113-18397892" },
  { area: "Marsfield", name: "56 Herring Road", type: "House", beds: "4房2浴", rent: 1100, perRoom: 275, note: "近 Macquarie Uni（盤源描述）；試點首選型", url: "https://www.homely.com.au/for-rent/marsfield-nsw-2122/real-estate/4-bedrooms" },
  { area: "Marsfield", name: "1 Dan Street", type: "House", beds: "4房2浴", rent: 1250, perRoom: 313, note: "Domain 列表（2026-12-09）", url: "https://www.domain.com.au/rent/marsfield-nsw-2122/?bedrooms=3-any&excludedeposittaken=1" },
  { area: "Marsfield", name: "160 Vimiera Road", type: "House", beds: "5房2浴", rent: 1350, perRoom: 270, note: "5住客觸發 boarding house 登記檢視", url: "https://www.domain.com.au/rent/marsfield-nsw-2122/?bedrooms=3-any&excludedeposittaken=1" },
  { area: "Marsfield", name: "2 Alan Bond Place", type: "House", beds: "5房3浴", rent: 1450, perRoom: 290, note: "即時可入住；5住客要先查登記", url: "https://www.domain.com.au/rent/marsfield-nsw-2122/?bedrooms=3-any&excludedeposittaken=1" },
  { area: "Eastwood / Epping / North Ryde", name: "周邊 4房 house 中位（見下表）", type: "House", beds: "4房", rent: 1200, perRoom: 300, note: "中位數，唔係單一盤源", url: "https://zoned.com.au/nsw/eastwood/rent" },
];

const MEDIANS = [
  { area: "Macquarie Park 本身", stock: "89.5% 公寓；4房單位只佔約0.3%（2021 Census 彙編）", median: "2房單位中位 $940/週、3房 $1,220–1,250、4房單位 bond 中位 $1,500（2113郵區，12個月至2026-07）", verdict: "唔啱做4房模型：多數得2–3房、strata 限制、每房成本 $383–470" },
  { area: "Marsfield", stock: "Townhouse + family house，校園西邊 1–2km，步行10–15分鐘（大學官方）", median: "4房 house 中位約 $1,250/週（REA 12個月）；觀察盤 $1,100–1,250", verdict: "第一試點：4房2浴 house、head ≤$1,100 先有薄利" },
  { area: "North Ryde", stock: "多數4–5房 house，距校3–4km、巴士約30分鐘（大學官方）", median: "4房 house 中位 $1,300/週（REA，54宗）", verdict: "盤源多但通勤弱，房租要再平先吸引" },
  { area: "Epping", stock: "高層公寓 + 大 house，Metro 一站到 Macquarie University，距校3–4km", median: "4+房 house bond 中位 $1,300/週（2026年6月季，2121郵區）", verdict: "交通好；平盤（$850–1,130 例子）要查狀況同距離" },
  { area: "Eastwood", stock: "舊式 house 為主，距校4–5km、巴士約30分鐘；華人生活圈成熟", median: "4房 house 中位 $1,200/週（REA，80宗）；bond 中位 $1,275（2122郵區）", verdict: "小紅書客源接受度可能較高，但通勤係賣點弱項" },
];

const COMPETITORS = [
  { name: "Central Courtyard（校內，2027官方價）", price: "Twin $308；6房單位 $436；4房單位 $461；Studio $564", note: "48週合約，2027-01-14 入住；342床（2027學生指南）", url: "https://students.mq.edu.au/uni-life/accommodation/central-courtyard/costs-and-payments" },
  { name: "Student Village North Ryde（Marsfield，906床）", price: "5房 ensuite 約 $357–430/週包 bills（聚合站2027價，須官網核實）", note: "步行5–10分鐘到校；呢個係最直接競爭對手", url: "https://amberstudent.com/places/student-village-north-ryde-sydney-1901300517146" },
  { name: "Dunmore Lang / Robert Menzies（校內學院）", price: "$614–796 / $501–772（2027學生指南，包餐）", note: "295 / 300床；包餐學院，唔係直接對手", url: "https://students.mq.edu.au/uni-life/accommodation/affiliated-colleges" },
  { name: "EPIISOD Macquarie Park（PBSA）", price: "Ensuite $627起；Studio $699起（Amber）", note: "17 Lachlan Ave；高端定價，唔好跟", url: "https://amberstudent.com/places/dwell-epiisod-macquarie-park-sydney-2509258984473" },
  { name: "The Switch Macquarie Park（PBSA）", price: "$679–899（2027學生指南）", note: "步行約10分鐘；包 bills", url: "https://www.switchliving.com.au/student-accommodation-sydney/macquarie-park/" },
  { name: "大學官方私人租務指引", price: "校外合租單間 $275–450/週；Studio/1房 $450起", note: "官方價格帶——你嘅房租定價唔應該高過呢個帶上限太多", url: "https://students.mq.edu.au/uni-life/accommodation/private" },
  { name: "華人渠道單間（今日悉尼觀察）", price: "Marsfield 次卧 $280包水電網；獨立衛浴短租 $310包水電；大房 $390", note: "真實掛牌價，顯示華人客源價格敏感度高", url: "https://www.sydneytoday.com/house_rent/1926601636400002" },
];

const XHS_EVIDENCE = [
  { title: "今日悉尼帖文直接寫「說明來自今日悉尼/小紅書」", detail: "Marsfield 次卧 $280/週包水電網，聯絡方式一欄叫查詢者講明來自「今日悉尼/小紅書」——證明同一批房源同時喺小紅書同今日澳洲派客，兩個渠道係同一客群。", url: "https://www.sydneytoday.com/house_rent/1926601636400002" },
  { title: "Marsfield 麥考瑞 $310 全包短租（今日悉尼）", detail: "獨立衛浴、包水電、2026-11-20 至 2027-02-22 短租，主打語言班同學——標題格式「地區+學校簡稱+價錢全包+日期短租」就係小紅書式標題。", url: "https://www.sydneytoday.com/house_rent/1926606778594001" },
  { title: "悉尼租房筆記聚合（AweHome discover）", detail: "公開頁面可見小紅書式筆記標題同標籤：#悉尼租房 #悉尼轉租 #找室友 #悉尼短租、2b2b、包bill、避雷、拎包入住、26fall。內容以轉租、找室友、避雷經驗、房源圖文為主。", url: "https://www.awehome.com/au/sydney/discover?page=1589" },
  { title: "Macquarie Park 學生公寓華人渠道掛牌", detail: "Herring Road Studio $559–699/週喺今日悉尼以小紅書式文案推廣（步行分鐘、包水電網、拎包入住）——PBSA 都用緊華人渠道派客。", url: "https://www.sydneytoday.com/house_rent/1926610641977003" },
];

const LEGAL = [
  { act: "分租（sublet）", status: "合法（有條件）", detail: "要業主書面同意；業主唔可不合理拒絕分租「部分」物業。Head tenant 對 subtenant 負 landlord 責任。", alt: "簽約前將分租同意、住客人數、房數寫入租約" },
  { act: "Bond", status: "合法（有上限）", detail: "Subtenant bond 上限4週租金，10日內交 NSW Fair Trading，唔可自己袋住。", alt: "合法登記 bond，唔收額外押金" },
  { act: "5名或以上付費住客", status: "高風險", detail: "可能屬 registrable general boarding house，要登記 + council 巡查。", alt: "試點 ≤4名付費住客；5+先問 council + 律師" },
  { act: "Co-living ≥6間私人房", status: "要審批", detail: "Housing SEPP 下要 development consent、manager、主要居所≥3個月。", alt: "普通 house 唔好扮 co-living 經營" },
  { act: "改客廳做睡房 / 間房", status: "高風險", detail: "通風、消防、規劃、業主同意、廣告真實性全部出事；strata 單位更嚴。", alt: "只租真睡房（有窗），客廳做賣點" },
  { act: "叫「licence」唔叫 tenancy", status: "高風險", detail: "標籤唔決定法律性質，實質係 tenancy 就受 Residential Tenancies Act 保障。", alt: "用正確合約類型，律師起草" },
  { act: "大額 upfront rent / service fee", status: "違法風險", detail: "Rent in advance 同前期費用有法定上限/禁收項目；2025-05-19起禁 no-grounds 終止、加租每年最多一次。", alt: "費用透明合法，唔收禁止費用" },
  { act: "短租 bridge（Airbnb式）", status: "要登記", detail: "STRA 要登記、守 code 同消防標準；Greater Sydney non-hosted 上限180日/年；strata 可禁非自住短租；要業主同意。", alt: "登記+同意先做，或用中租合約；最好談 rent-free" },
  { act: "廣告按國籍/性別揀客", status: "歧視風險", detail: "NSW Anti-Discrimination Act 禁止住宿歧視；共享住宿例外狹窄，唔好自行引用。小紅書文案一樣受澳洲法管。", alt: "中性準則（入住日、租期、預算），一致篩選" },
  { act: "假盤測需求", status: "誤導風險", detail: "未簽 head lease 就扮有真盤收訂，屬 misleading conduct。", alt: "標明 EOI/籌備中、唔收任何費用、相片註明示意" },
];

const RISKS = [
  ["業主唔書面同意分租", "中", "高", "簽約前寫入租約，唔同意就唔簽"],
  ["Head rent/房過高，房租賣唔起", "中高", "高", "守 $270/房紅線（房租$450時）；Macquarie 實價下紅線更低，見計算器"],
  ["小紅書查詢多但預算低（$280–350為主）", "高", "高", "先做 EOI 測試，預算分佈唔達標就唔簽貴盤"],
  ["入住率低過85%（學期尾/暑假）", "高", "高", "租期對齊學期、逐月入住假設、bridge 客源"],
  ["5+住客/改房觸發 boarding/規劃執法", "中", "高", "≤4付費住客、唔改客廳、查 council"],
  ["早入市 carrying cost 食晒利潤", "中", "高", "1月中先簽、爭取 rent-free/延遲起租"],
  ["欠租/損壞/糾紛", "中", "中高", "Bond 合法登記、書面合約、保險申報實際用途"],
  ["Bills 爆升（冷氣）", "中", "中", "合法 fair-use 條款、節能傢電、逐月監察"],
  ["Strata 投訴/執法（Macquarie Park 公寓）", "中", "中", "優先獨立 house；公寓先查 by-laws"],
  ["管理時間被低估", "高", "中", "計入自己時薪、清潔外判報價"],
];

const SOURCES: [string, string][] = [
  ["Domain — Macquarie Park 盤源例子", "https://www.domain.com.au/1608-3-mooltan-avenue-macquarie-park-nsw-2113-17327733"],
  ["Domain — Marsfield 列表", "https://www.domain.com.au/rent/marsfield-nsw-2122/?bedrooms=3-any&excludedeposittaken=1"],
  ["Macquarie Park 租金中位（bond數據彙編）", "https://propertygo.com.au/suburbs/nsw/macquarie-park-2113"],
  ["Eastwood/Marsfield 2122 bond 中位（NSW DCJ彙編）", "https://zoned.com.au/nsw/eastwood/rent"],
  ["Epping 2121 bond 中位（NSW DCJ彙編）", "https://zoned.com.au/nsw/epping/rent"],
  ["Macquarie University — Central Courtyard 2027價", "https://students.mq.edu.au/uni-life/accommodation/central-courtyard/costs-and-payments"],
  ["Macquarie University — 私人租務指引同各區距離", "https://students.mq.edu.au/uni-life/accommodation/private"],
  ["Macquarie University — 附屬學院", "https://students.mq.edu.au/uni-life/accommodation/affiliated-colleges"],
  ["Student Village North Ryde（Amber）", "https://amberstudent.com/places/student-village-north-ryde-sydney-1901300517146"],
  ["EPIISOD Macquarie Park（Amber）", "https://amberstudent.com/places/dwell-epiisod-macquarie-park-sydney-2509258984473"],
  ["今日悉尼 — Marsfield 次卧 $280（提及小紅書）", "https://www.sydneytoday.com/house_rent/1926601636400002"],
  ["今日悉尼 — Marsfield $310 短租", "https://www.sydneytoday.com/house_rent/1926606778594001"],
  ["AweHome — 悉尼租房筆記聚合", "https://www.awehome.com/au/sydney/discover?page=1589"],
  ["NSW — 分享/分租規則", "https://www.nsw.gov.au/housing-and-construction/rules/sharing-a-residential-rental-property"],
  ["NSW Fair Trading — 租務法改革", "https://www.nsw.gov.au/departments-and-agencies/fair-trading/changes-to-rental-laws"],
  ["NSW — 出租物業最低標準", "https://www.nsw.gov.au/housing-and-construction/rules/minimum-standards-for-rental-properties"],
  ["NSW — 短租住宿 STRA", "https://www.nsw.gov.au/housing-and-construction/short-term-rental-accommodation"],
  ["Service NSW — Boarding house 登記", "https://www.service.nsw.gov.au/transaction/apply-for-boarding-house-registration"],
  ["NSW Planning — Boarding houses 同 co-living", "https://www.planning.nsw.gov.au/the-planning-system/housing/housing-sepp/boarding-houses-and-co-living"],
];

/* ---------------- 計算器 ---------------- */

type Inputs = {
  headRent: number;
  rooms: number;
  roomRent: number;
  occupancy: number; // %
  opex: number; // per room per week
  badDebt: number; // %
  capex: number; // per room
  earlyWeeks: number;
  bridgeOcc: number; // %
};

const PRESETS: { label: string; values: Inputs }[] = [
  { label: "Macquarie 現實版（Marsfield $1,100／房租$400）", values: { headRent: 1100, rooms: 4, roomRent: 400, occupancy: 90, opex: 85, badDebt: 2, capex: 3000, earlyWeeks: 2, bridgeOcc: 0 } },
  { label: "Base（Marsfield $1,100／房租$420）", values: { headRent: 1100, rooms: 4, roomRent: 420, occupancy: 90, opex: 74.5, badDebt: 0, capex: 3000, earlyWeeks: 0, bridgeOcc: 0 } },
  { label: "樂觀（房租$480／95%入住）", values: { headRent: 1100, rooms: 4, roomRent: 480, occupancy: 95, opex: 79.3, badDebt: 0, capex: 3000, earlyWeeks: 0, bridgeOcc: 0 } },
  { label: "保守（內城 $1,500／房租$450）", values: { headRent: 1500, rooms: 4, roomRent: 450, occupancy: 85, opex: 86.5, badDebt: 0, capex: 3000, earlyWeeks: 0, bridgeOcc: 0 } },
  { label: "Macquarie Park 公寓（3房 $1,150／房租$420）", values: { headRent: 1150, rooms: 3, roomRent: 420, occupancy: 90, opex: 85, badDebt: 2, capex: 3000, earlyWeeks: 2, bridgeOcc: 0 } },
];

const fmt = (n: number) =>
  (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-AU");

export default function KatieMacquarieParkPage() {
  const [inp, setInp] = useState<Inputs>(PRESETS[0].values);
  const set = (k: keyof Inputs) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setInp((p) => ({ ...p, [k]: Number(e.target.value) }));

  const r = useMemo(() => {
    const occ = inp.occupancy / 100;
    const bad = inp.badDebt / 100;
    const weeklyRevenue = inp.rooms * inp.roomRent * occ * (1 - bad);
    const weeklyOpex = inp.rooms * inp.opex;
    const weeklyProfit = weeklyRevenue - inp.headRent - weeklyOpex;
    const annualProfit = weeklyProfit * 52;
    const breakEvenOcc =
      inp.rooms * inp.roomRent * (1 - bad) > 0
        ? ((inp.headRent + weeklyOpex) / (inp.rooms * inp.roomRent * (1 - bad))) * 100
        : 0;
    const breakEvenRent =
      inp.rooms * occ * (1 - bad) > 0
        ? (inp.headRent + weeklyOpex) / (inp.rooms * occ * (1 - bad))
        : 0;
    // 目標利潤 $50/房/週下嘅 head rent 上限
    const maxHeadPerRoom = inp.roomRent * occ * (1 - bad) - inp.opex - 50;
    const bond = inp.headRent * 4;
    const capexTotal = inp.capex * inp.rooms;
    const bridgeNetWeekly = (inp.bridgeOcc / 100) * inp.rooms * inp.roomRent * 0.8;
    const earlyCost = inp.earlyWeeks * Math.max(0, inp.headRent - bridgeNetWeekly);
    const upfront = bond + capexTotal + earlyCost;
    const paybackMonths = annualProfit > 0 ? upfront / (annualProfit / 12) : Infinity;
    return { weeklyRevenue, weeklyProfit, annualProfit, breakEvenOcc, breakEvenRent, maxHeadPerRoom, bond, capexTotal, earlyCost, upfront, paybackMonths };
  }, [inp]);

  const fields: { k: keyof Inputs; label: string; min: number; max: number; step: number; unit: string }[] = [
    { k: "headRent", label: "Head rent（成間週租）", min: 600, max: 2200, step: 10, unit: "$/週" },
    { k: "rooms", label: "有窗可租房數", min: 2, max: 6, step: 1, unit: "間" },
    { k: "roomRent", label: "房租（包 bills+傢俬）", min: 280, max: 600, step: 5, unit: "$/房/週" },
    { k: "occupancy", label: "平均入住率", min: 50, max: 100, step: 1, unit: "%" },
    { k: "opex", label: "營運成本（bills/清潔/保險/管理等）", min: 40, max: 140, step: 0.5, unit: "$/房/週" },
    { k: "badDebt", label: "欠租壞帳", min: 0, max: 10, step: 0.5, unit: "%" },
    { k: "capex", label: "傢俬佈置 capex", min: 0, max: 6000, step: 100, unit: "$/房" },
    { k: "earlyWeeks", label: "提早入市空置", min: 0, max: 12, step: 1, unit: "週" },
    { k: "bridgeOcc", label: "Bridge 短租入住率（淨收入打八折計）", min: 0, max: 100, step: 5, unit: "%" },
  ];

  return (
    <main className="katie-mq">
      <style>{`
        .katie-mq{--ink:#1c2430;--mut:#5b6675;--line:#e3e8ef;--acc:#fe6e00;--bg:#fffaf4;--card:#fff;--bad:#b3261e;--good:#137333;
          font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang TC","Microsoft JhengHei",sans-serif;
          color:var(--ink);background:var(--bg);line-height:1.65;box-sizing:border-box;max-width:1080px;margin:0 auto;padding:24px 16px 64px;overflow-x:hidden}
        .katie-mq *{box-sizing:border-box}
        .katie-mq h1{font-size:clamp(24px,4.5vw,38px);line-height:1.25;margin:8px 0 6px}
        .katie-mq h2{font-size:clamp(19px,3vw,25px);margin:40px 0 10px;padding-top:18px;border-top:2px solid var(--line)}
        .katie-mq h3{font-size:17px;margin:22px 0 6px}
        .katie-mq p{margin:8px 0}
        .katie-mq .sub{color:var(--mut);font-size:14px}
        .katie-mq .verdict{background:var(--card);border:1px solid var(--line);border-left:6px solid var(--acc);border-radius:12px;padding:16px 18px;margin:16px 0}
        .katie-mq .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:14px 0}
        .katie-mq .kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px}
        .katie-mq .kpi b{display:block;font-size:21px;color:var(--acc)}
        .katie-mq .kpi span{font-size:13px;color:var(--mut)}
        .katie-mq .tblwrap{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:10px 0}
        .katie-mq table{border-collapse:collapse;width:100%;min-width:640px;background:var(--card);font-size:14px}
        .katie-mq th,.katie-mq td{border:1px solid var(--line);padding:8px 10px;text-align:left;vertical-align:top}
        .katie-mq th{background:#fff1e4}
        .katie-mq a{color:#b34d00;word-break:break-word}
        .katie-mq .warn{background:#fdf0ef;border:1px solid #f2c6c2;border-radius:12px;padding:12px 16px;margin:12px 0}
        .katie-mq .note{background:#eef4ff;border:1px solid #c9dcff;border-radius:12px;padding:12px 16px;margin:12px 0}
        .katie-mq .calc{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:14px 0}
        .katie-mq .presets{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}
        .katie-mq .presets button{border:1px solid var(--acc);background:#fff;color:#b34d00;border-radius:999px;padding:6px 12px;cursor:pointer;font-size:13px}
        .katie-mq .presets button:hover{background:#fff1e4}
        .katie-mq .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px 20px}
        .katie-mq label{font-size:13px;color:var(--mut);display:block}
        .katie-mq label b{color:var(--ink);font-size:15px}
        .katie-mq input[type=range]{width:100%}
        .katie-mq .outs{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:16px}
        .katie-mq .out{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:12px}
        .katie-mq .out b{display:block;font-size:20px}
        .katie-mq .out span{font-size:13px;color:var(--mut)}
        .katie-mq .pos{color:var(--good)} .katie-mq .neg{color:var(--bad)}
        .katie-mq ul{padding-left:20px;margin:8px 0}
        .katie-mq .src{font-size:13px;color:var(--mut)}
        .katie-mq .src li{margin:4px 0}
      `}</style>

      <p className="sub">佳寓 PrimeLiving · 投資者研究 · Katie 試點 · 數據查閱 2026-12-09 · 金額 AUD</p>
      <h1>Macquarie Park 學生共居試點：盤源、小紅書客源、動態計算</h1>

      <div className="verdict">
        <p><strong>結論先講：Macquarie Park 值得試，但試點唔應該喺 Macquarie Park 本身嘅公寓，而係 Marsfield／Epping 嘅 4 房 house。</strong>
        Macquarie Park 本身 89.5% 係公寓、4 房單位只佔約 0.3%，3 房公寓週租 $900–1,290（每房 $300–430）加 strata 限制，數學同法律都唔啱。
        Marsfield 4 房 house $1,100–1,250（每房 $275–313）先接近可行線。</p>
        <p><strong>第二個修正：房租唔好用 $450 做假設。</strong>校內 Central Courtyard 四房單位每人 $461/週、Student Village ensuite 約 $357–430、
        大學官方校外合租帶 $275–450、華人渠道 Marsfield 單間掛牌 $280–390 包 bills。小紅書客源價格敏感，
        測試價應該係 <strong>$380 同 $420</strong>，唔係 $450–500。</p>
      </div>

      <div className="kpis">
        <div className="kpi"><b>$270/房/週</b><span>Head rent 上限（房租$450、90%入住、opex $85、目標利潤$50/房）</span></div>
        <div className="kpi"><b>約 $225–243/房</b><span>房租 $400–420 時嘅 head 上限（同上口徑）——即 4 房 head 要 ≤約 $900–970 先有 $50/房利潤</span></div>
        <div className="kpi"><b>44,000+</b><span>Macquarie University 學生，來自115+國家；國際生約10,000–12,000（各來源口徑不一）</span></div>
        <div className="kpi"><b>2027-02-22</b><span>Session 1 開課；Kickstart 2月15–23日。12月測試、1月中簽、1月底起租</span></div>
      </div>
      <p className="sub">證據分級：盤源同掛牌價係 2026-12-09 觀察嘅 asking rent；中位數來自 NSW bond 數據彙編同平台統計；opex、capex、入住率係估算假設，要報價同實測校準。所有盤源睡房有窗狀態未能由平面圖核實，全部標「未核實」，簽約前實地逐間影相確認。</p>

      <h2>一、Macquarie Park 區域分析</h2>
      <p>Macquarie University Wallumattagal Campus 喺 Macquarie Park，Metro M1 線有 Macquarie University 同 Macquarie Park 兩個站，
      去 CBD 約 25–30 分鐘（各來源估算不一）。大學官方指引：Macquarie Park 同 Marsfield 距校 1–2km（步行10–20分鐘），
      North Ryde 同 Epping 3–4km，Eastwood 4–5km。</p>
      <div className="tblwrap"><table>
        <thead><tr><th>區域</th><th>房屋存量</th><th>租金中位／觀察</th><th>判斷</th></tr></thead>
        <tbody>{MEDIANS.map((m) => (
          <tr key={m.area}><td><strong>{m.area}</strong></td><td>{m.stock}</td><td>{m.median}</td><td>{m.verdict}</td></tr>
        ))}</tbody>
      </table></div>

      <h3>真實盤源樣本（2026-12-09，asking rent，有窗未核實）</h3>
      <div className="tblwrap"><table>
        <thead><tr><th>區域</th><th>盤源</th><th>類型</th><th>房/浴</th><th>週租</th><th>$/房</th><th>備註</th></tr></thead>
        <tbody>{LISTINGS.map((l) => (
          <tr key={l.area + l.name}>
            <td>{l.area}</td>
            <td><a href={l.url} target="_blank" rel="noreferrer">{l.name}</a></td>
            <td>{l.type}</td><td>{l.beds}</td><td>{fmt(l.rent)}</td><td>{fmt(l.perRoom)}</td><td>{l.note}；有窗未核實</td>
          </tr>
        ))}</tbody>
      </table></div>
      <div className="note"><strong>點揀盤：</strong>獨立 house（非 strata）、4 間真睡房全部有窗、≥2 浴、保留客廳做共用、業主書面同意分租 4 人寫入租約、
      租期 12 個月 + 續租 option。$/房 高過 $330 而房租只能賣 $400 左右嘅盤直接放棄；1 浴 4 人、書房扮睡房、業主唔肯書面同意，一律唔簽。</div>

      <h3>競爭對手價格（你嘅房租天花板）</h3>
      <div className="tblwrap"><table>
        <thead><tr><th>產品</th><th>週租</th><th>備註</th></tr></thead>
        <tbody>{COMPETITORS.map((c) => (
          <tr key={c.name}><td><a href={c.url} target="_blank" rel="noreferrer">{c.name}</a></td><td>{c.price}</td><td>{c.note}</td></tr>
        ))}</tbody>
      </table></div>
      <p>含意：你嘅產品係「house 私人有窗房、共用浴、包 bills 傢俬」，合理定價帶係 <strong>$380–440</strong>。
      賣 $480+ 就直接撞 Central Courtyard 四房單位（$461，校內）同 Student Village ensuite，冇勝算；賣 $350 以下就冇利潤空間。</p>

      <h2>二、小紅書客源：可觀察證據同需求測試</h2>
      <div className="warn"><strong>先講清楚證據邊界：</strong>小紅書帖文喺公開搜尋引擎基本冇索引（2026-12-09 用 site:xiaohongshu.com 等查詢查唔到 Macquarie 租房帖），
      冇帳戶就睇唔到帖文互動數、私信轉化同真實查詢量。以下係公開渠道可核實嘅證據，唔好將任何「小紅書流量數字」當真，
      除非係自己帳戶後台數據。</div>
      <div className="tblwrap"><table>
        <thead><tr><th>公開證據</th><th>說明</th></tr></thead>
        <tbody>{XHS_EVIDENCE.map((x) => (
          <tr key={x.title}><td><a href={x.url} target="_blank" rel="noreferrer">{x.title}</a></td><td>{x.detail}</td></tr>
        ))}</tbody>
      </table></div>
      <p><strong>學生用嘅搜尋詞／標籤（公開筆記可見）：</strong>#悉尼租房 #悉尼轉租 #悉尼短租 #找室友 #留學生租房、麥考瑞大學租房、Macquarie Park 租房、
      Marsfield／Epping 租房、包bill、拎包入住、避雷、26fall／27fall。內容格式以轉租帖、找室友、避雷經驗、房源圖文／視頻為主，
      標題通常係「地區＋學校＋價錢＋包bill＋入住日期」。</p>
      <p><strong>價格訊號：</strong>華人渠道 Marsfield 單間 $280–390 包 bills 係真實掛牌，PBSA studio $559–699 係另一端。
      即係小紅書客源入面，合租單間預算集中喺 $300–420 帶，呢個就係測試要驗證嘅核心假設。</p>

      <h3>小紅書需求測試計劃（2–4 週，先測後簽）</h3>
      <ul>
        <li><strong>帳戶：</strong>用真實身份開運營帳戶，簡介寫明係籌備中嘅學生合租項目、地區 Macquarie／Marsfield，唔扮學生、唔扮大學認可。</li>
        <li><strong>帖文矩陣：</strong>同一產品測兩個價——Marsfield 4房2浴 house 私人有窗房包 bills 傢俬，<strong>$380 同 $420</strong> 各一帖；
        再加一帖「麥考瑞租房避雷／價格地圖」內容帖（用本頁真實數據）引流。文案標明「籌備中 EOI、未簽約、唔收任何費用」，相片用示意圖並註明。</li>
        <li><strong>同步渠道：</strong>今日澳洲／今日悉尼同 Flatmates 同步登 EOI，比較邊個渠道查詢質素高；WeChat 群同 MQ CSSA 只可以經管理員同意先推廣，唔好 spam。</li>
        <li><strong>收集數據：</strong>私信查詢數、完成簡單表格數（入住日、租期、預算上限、人數；大學自願填）、預算分佈、願意睇房意向。唔好要求護照／簽證副本做測試。</li>
        <li><strong>Go／No-go 門檻（建議，要按結果校準）：</strong>14 日內完成表格 ≥30、其中 ≥12 個預算 ≥測試價且入住日喺開學前 2 週內、≥6 個願意睇房——先值得簽 head lease（4 間房要約 3 倍 funnel）。
        若查詢多但預算普遍 $350 以下，即係定價過高，唔好簽貴盤；總查詢 &lt;10 就停，渠道或產品有問題。</li>
        <li><strong>合規：</strong>唔用假盤釣魚、唔收訂金、廣告唔按國籍／性別篩選（澳洲歧視法）、只收租務相關自願資料、安全保存。</li>
      </ul>

      <h2>三、時間：幾時攞盤</h2>
      <p>Macquarie 2027：Kickstart 2月15–23日、Session 1 2月22日開課；Central Courtyard 48週合約 1月14日入住，
      Student Village 2027 房源 1月起。學生通常開學前 4–12 週開始認真搵房，落地前後係成交高峰。</p>
      <ul>
        <li><strong>12月9日–1月初：</strong>小紅書／今日澳洲／Flatmates EOI 測試 + 睇盤 + 同業主談條款。</li>
        <li><strong>1月中：</strong>達門檻先簽 head lease（開學前約4–5週）。</li>
        <li><strong>1月底–2月初起租：</strong>留時間佈置，俾學生 orientation 前入住；爭取延遲 commencement 或 2–4 週 rent-free fit-out。</li>
      </ul>
      <div className="tblwrap"><table>
        <thead><tr><th>提早入市</th><th>Head $1,100 空置成本</th><th>Head $1,300 空置成本</th></tr></thead>
        <tbody>
          {[2, 4, 6, 8, 12].map((w) => (
            <tr key={w}><td>{w} 週</td><td>{fmt(1100 * w)}</td><td>{fmt(1300 * w)}</td></tr>
          ))}
        </tbody>
      </table></div>
      <p>Bridge 短租要業主同意 + STRA 登記 + strata 檢查，入住率要好高先打和（計算器可拉 bridge 入住率睇）。
      最乾淨嘅 bridge 係談判：rent-free、延遲起租、起租日綁 orientation 前一週。唔好 12 月全租空置等 2 月。</p>

      <h2>四、動態計算器</h2>
      <p>拉動變數即時睇利潤同風險。情景按鈕跟之前研究口徑（opex 約 $74.5–86.5/房/週、未扣壞帳嘅情景已註明）；
      「Macquarie 現實版」用房租 $400、opex $85、壞帳 2%。</p>
      <div className="calc">
        <div className="presets">
          {PRESETS.map((p) => (
            <button key={p.label} type="button" onClick={() => setInp(p.values)}>{p.label}</button>
          ))}
        </div>
        <div className="grid">
          {fields.map((f) => (
            <label key={f.k}>
              {f.label}：<b>{inp[f.k]} {f.unit}</b>
              <input type="range" min={f.min} max={f.max} step={f.step} value={inp[f.k]} onChange={set(f.k)} />
            </label>
          ))}
        </div>
        <div className="outs">
          <div className="out"><b className={r.weeklyProfit >= 0 ? "pos" : "neg"}>{fmt(r.weeklyProfit)}/週</b><span>每週利潤（未計 capex 攤分）</span></div>
          <div className="out"><b className={r.annualProfit >= 0 ? "pos" : "neg"}>{fmt(r.annualProfit)}/年</b><span>年利潤（未計 capex）</span></div>
          <div className="out"><b>{r.breakEvenOcc.toFixed(0)}%</b><span>打和入住率</span></div>
          <div className="out"><b>{fmt(r.breakEvenRent)}/房</b><span>打和房租</span></div>
          <div className="out"><b>{fmt(r.maxHeadPerRoom)}/房</b><span>Head 上限/房（目標利潤 $50/房/週）</span></div>
          <div className="out"><b>{fmt(r.upfront)}</b><span>前期現金（bond {fmt(r.bond)} 可退 + capex {fmt(r.capexTotal)} + 提早入市淨成本 {fmt(r.earlyCost)}）</span></div>
          <div className="out"><b>{Number.isFinite(r.paybackMonths) ? r.paybackMonths.toFixed(1) + " 個月" : "唔回本"}</b><span>簡單回本期（前期現金 ÷ 月利潤）</span></div>
        </div>
        <p className="sub">公式：週收入 = 房數 × 房租 × 入住率 ×（1−壞帳）；週利潤 = 收入 − head rent − 房數×opex；
        打和入住率 =（head + opex 總額）÷（房數 × 房租 ×（1−壞帳））；head 上限/房 = 房租×入住率×（1−壞帳）− opex − $50。
        入住率實際逐月波動（2月高、學期尾低），全年平均數要保守啲用。</p>
      </div>

      <h2>五、NSW 法律灰色地帶邊界</h2>
      <p>以下係合規邊界，唔係規避指南，唔係法律意見。簽 head lease 前揾 NSW solicitor 睇租約同分租條款，
      向所屬 council 書面查 boarding／co-living 定義，strata 盤查 by-laws，會計師查稅務結構。</p>
      <div className="tblwrap"><table>
        <thead><tr><th>做法</th><th>狀態</th><th>說明</th><th>合規替代</th></tr></thead>
        <tbody>{LEGAL.map((l) => (
          <tr key={l.act}><td><strong>{l.act}</strong></td><td>{l.status}</td><td>{l.detail}</td><td>{l.alt}</td></tr>
        ))}</tbody>
      </table></div>

      <h2>六、風險登記</h2>
      <div className="tblwrap"><table>
        <thead><tr><th>風險</th><th>可能性</th><th>影響</th><th>緩解</th></tr></thead>
        <tbody>{RISKS.map((x) => (
          <tr key={x[0]}><td>{x[0]}</td><td>{x[1]}</td><td>{x[2]}</td><td>{x[3]}</td></tr>
        ))}</tbody>
      </table></div>

      <h2>結論同下一步</h2>
      <ul>
        <li><strong>第一試點：</strong>Marsfield（或 Epping 平盤）4房2浴獨立 house，head 目標 ≤$1,100，理想 ≤$1,000；Macquarie Park 公寓唔做第一間。</li>
        <li><strong>先測客源：</strong>即刻做小紅書 + 今日澳洲 + Flatmates EOI，測 $380／$420，14 日達門檻先簽。</li>
        <li><strong>時間：</strong>12月測試、1月中簽、1月底／2月初起租，爭取 rent-free。</li>
        <li><strong>紅線：</strong>業主書面同意、≤4名付費住客、只租有窗真睡房、唔收禁止費用、廣告唔歧視唔誤導。</li>
      </ul>

      <h2>來源（查閱 2026-12-09）</h2>
      <ul className="src">
        {SOURCES.map(([label, url]) => (
          <li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>
        ))}
      </ul>
      <p className="sub">未能核實：每盤睡房有窗與否同平面圖、步行去校分鐘（除大學官方區域距離外）、小紅書帖文互動同私信轉化（冇帳戶睇唔到）、
      平台佣金、傢俬 capex 同 bills 實際報價、Macquarie census 日。盤源隨時下架或改價，簽約前回原盤核實。</p>
    </main>
  );
}
