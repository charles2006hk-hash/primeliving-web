'use client';

import React, { useState, useMemo } from 'react';
import {
  Building2,
  ShieldCheck,
  Users,
  CheckCircle2,
  Sliders,
  Calculator,
  Printer,
  ArrowRight,
  Layers,
  Lock,
  Sparkles,
  BarChart3,
  Briefcase,
  Cpu,
  AlertTriangle,
  Award,
  Landmark,
  FileCheck2,
  Globe,
} from 'lucide-react';

// ============================================================================
// 財務精確運算工具：統一以整數「分 (Cents)」計算，徹底避免 JS 浮點數誤差
// ============================================================================
const toCents = (val: number): number => Math.round((Number(val) || 0) * 100);
const fromCents = (cents: number): number => Number((cents / 100).toFixed(2));

const formatHKD = (amount: number): string =>
  `HK$${Math.round(amount).toLocaleString('en-US')}`;

const formatHKDExact = (amount: number): string =>
  `HK$${amount.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;

type CoopModelId = 'managed' | 'master_lease' | 'joint_venture';
type AssetHoldMode = 'buy' | 'lease';

interface CooperationModel {
  id: CoopModelId;
  badge: string;
  highlight: boolean;
  title: string;
  subtitle: string;
  feeStructure: string;
  riskBearer: string;
  targetAsset: string;
  cashflow: string;
  highlights: string[];
  details: {
    bestFor: string;
    investorDuties: string[];
    teamDuties: string[];
    settlement: string;
    timeline: string[];
  };
}

export default function InvestorPitchPage() {
  // 1. 合作模式切換狀態（預設聚焦本輪首推：整棟深度全權委託管理）
  const [selectedModel, setSelectedModel] = useState<CoopModelId>('managed');

  // 2. 動態財務模擬器參數（現場洽談時可直接拖拉演釋）
  const [assetHoldMode, setAssetHoldMode] = useState<AssetHoldMode>('buy');
  const [roomCount, setRoomCount] = useState<number>(10); // 單棟模型：預設 10 間房
  const [avgMonthlyRent, setAvgMonthlyRent] = useState<number>(9000); // 系統驗證均價 HK$9,000
  const [occupancyRate, setOccupancyRate] = useState<number>(100); // 抗風險壓力測試：75% ~ 100%
  const [baseFeeRate, setBaseFeeRate] = useState<number>(15); // 基礎管理費比例 (%)
  const [bonusFeeRate, setBonusFeeRate] = useState<number>(5); // 達標獎勵費比例 (入住率 >= 95% 觸發)
  const [annualOpexPerRoom, setAnnualOpexPerRoom] = useState<number>(3000); // 每房年均維護清潔雜費

  // 資產投入參數（購置整棟 vs 承租整棟）
  const [propertyCapexWan, setPropertyCapexWan] = useState<number>(1500); // 購置及翻新總投入（單位：萬 HKD）
  const [masterMonthlyRent, setMasterMonthlyRent] = useState<number>(48000); // 整棟承租大業主月租（承租模式用）
  const [renovationCapexWan, setRenovationCapexWan] = useState<number>(40); // 承租模式裝修及家具啟動費（萬 HKD）

  // ============================================================================
  // 核心收益與壓力測試計算引擎（全整數分運算）
  // ============================================================================
  const calcScenario = (occPercent: number) => {
    // 1. 年度總租金毛收入 = 房數 * 月租 * 12 * 入住率
    const monthlyRentCents = toCents(avgMonthlyRent);
    const grossAnnualRevenueCents = Math.round(
      (monthlyRentCents * roomCount * 12 * occPercent) / 100
    );

    // 2. 團隊深度全權管理收費（盈虧投資方負責，收費與表現掛鉤）
    const baseFeeCents = Math.round((grossAnnualRevenueCents * baseFeeRate) / 100);
    // 入住率 >= 95% 才觸發獎勵式管理費，確保利益高度綁定
    const isBonusTriggered = occPercent >= 95;
    const bonusFeeCents = isBonusTriggered
      ? Math.round((grossAnnualRevenueCents * bonusFeeRate) / 100)
      : 0;
    const totalManagementFeeCents = baseFeeCents + bonusFeeCents;

    // 3. 年度物業營運維護費（清潔、維修、耗材等實報實銷估算）
    const annualOpexCents = toCents(annualOpexPerRoom) * roomCount;

    // 4. 整棟大業主租金成本（僅「整棟承租模式」計入）
    const masterLeaseAnnualCents =
      assetHoldMode === 'lease' ? toCents(masterMonthlyRent) * 12 : 0;

    // 5. 投資方年度淨現金流（盈虧歸屬投資方）
    const investorNetCashflowCents =
      grossAnnualRevenueCents -
      totalManagementFeeCents -
      annualOpexCents -
      masterLeaseAnnualCents;

    // 6. 投資回報率 (Yield / ROI) 與回本週期
    const totalCapitalCents =
      assetHoldMode === 'buy'
        ? toCents(propertyCapexWan * 10000)
        : toCents(renovationCapexWan * 10000);

    const annualYieldPercent =
      totalCapitalCents > 0
        ? Number(((investorNetCashflowCents / totalCapitalCents) * 100).toFixed(2))
        : 0;

    const paybackYears =
      investorNetCashflowCents > 0 && totalCapitalCents > 0
        ? Number((totalCapitalCents / investorNetCashflowCents).toFixed(1))
        : null;

    const profitPerRoomAnnual =
      roomCount > 0 ? fromCents(Math.round(investorNetCashflowCents / roomCount)) : 0;

    return {
      occPercent,
      grossAnnualRevenue: fromCents(grossAnnualRevenueCents),
      baseFee: fromCents(baseFeeCents),
      bonusFee: fromCents(bonusFeeCents),
      isBonusTriggered,
      totalManagementFee: fromCents(totalManagementFeeCents),
      annualOpex: fromCents(annualOpexCents),
      masterLeaseAnnual: fromCents(masterLeaseAnnualCents),
      investorNetCashflow: fromCents(investorNetCashflowCents),
      annualYieldPercent,
      paybackYears,
      profitPerRoomAnnual,
    };
  };

  const liveResult = useMemo(
    () => calcScenario(occupancyRate),
    [
      roomCount,
      avgMonthlyRent,
      occupancyRate,
      baseFeeRate,
      bonusFeeRate,
      annualOpexPerRoom,
      assetHoldMode,
      propertyCapexWan,
      masterMonthlyRent,
      renovationCapexWan,
    ]
  );

  // 三檔壓力測試對比表（100% 滿租實績 / 90% 穩健情境 / 80% 極端壓力測試）
  const stressScenarios = useMemo(
    () => [calcScenario(100), calcScenario(90), calcScenario(80)],
    [
      roomCount,
      avgMonthlyRent,
      baseFeeRate,
      bonusFeeRate,
      annualOpexPerRoom,
      assetHoldMode,
      propertyCapexWan,
      masterMonthlyRent,
      renovationCapexWan,
    ]
  );

  // ============================================================================
  // 三種合作模式配置資料（含點擊展開之完整結構細節）
  // ============================================================================
  const cooperationModels: CooperationModel[] = [
    {
      id: 'managed',
      badge: '本輪首推 · 深度綁定',
      highlight: true,
      title: '模式一：整棟投資 + 深度全權委託管理',
      subtitle: '投資方持有整棟資產並自負盈虧，佳寓全權運營按比例收費',
      feeStructure: '基礎管理費 + 績效獎勵費（按租金比例）',
      riskBearer: '盈虧由投資方負責，團隊透過獎勵機制深度綁定滿租率',
      targetAsset: '整棟唐樓 / 整棟別墅 / 整層物業（約 10 間房起）',
      cashflow: '租金多數全年預繳，先收款後服務，無收賬壞賬風險',
      highlights: [
        '物業產權 / 租約與核心資產增值 100% 歸屬投資方',
        '免去繁瑣招租、改造、維修、退租與打厘印行政負擔',
        '即時接入自研 ERP 系統與財務對賬平台，每一筆收支透明可查',
        '共享 500 房流量池與留學/身份/求職部門精準客源，極速滿租',
      ],
      details: {
        bestFor:
          '看好香港整棟物業增值與高租金回報，但不願投入時間管理瑣碎租務的資產型投資者',
        investorDuties: [
          '負責整棟物業購置或承租簽約、翻新及家具資本開支 (CAPEX)',
          '承擔項目實際營運盈虧，享有 100% 物業升值與超額租金紅利',
          '透過佳寓 ERP 系統隨時查核銀行流水、租客合約與月度損益表',
        ],
        teamDuties: [
          '空間改造規劃、裝修監工、軟裝配置與合規驗收',
          '全渠道招租定價（留學/身份/求職部門導流 + 社團推廣）',
          '租客 KYC、電子簽約、批量打厘印、日常管家、維修與退租結算',
        ],
        settlement:
          '租客預繳租金直接進入共管/指定帳戶 ➔ 按月或按季依實收租金結算基礎管理費；年度入住率達 ≥95% 時觸發績效獎勵費。',
        timeline: [
          '第 1–2 週：盤源評估與整棟收益測算',
          '第 3–6 週：空間煥新改造與家具進場',
          '第 7–8 週：雙品牌聯動預售鎖客',
          '第 9 週起：滿租交付與系統化透明對賬',
        ],
      },
    },
    {
      id: 'master_lease',
      badge: '穩健收息型',
      highlight: false,
      title: '模式二：整棟物業包租承租',
      subtitle: '投資方購買整棟物業後長租予港灣之家 / 佳寓',
      feeStructure: '固定協定租金（承租後由我方自負盈虧）',
      riskBearer: '運營盈虧與空置風險由管理方承擔',
      targetAsset: '優質地段整棟或整層住宅物業',
      cashflow: '投資方按合約週期收取固定租金，收益可預測性高',
      highlights: [
        '適合偏好純被動固定租金收益的保守型物業投資者',
        '長租期鎖定大業主回報，毋須理會日常市場租金波動',
        '由佳寓負責空間煥新升級，同時提升物業長期資產價值',
      ],
      details: {
        bestFor:
          '追求穩定固定現金流、不願承擔任何空置或運營波動的保守收息型投資者',
        investorDuties: [
          '提供合規產權之整棟或整層物業，並簽訂中長期大業主租約（一般 3–5 年起）',
          '配合提供必要之免租裝修期（視改造規模協商）及結構性大修責任',
          '按約定週期收取固定租金，無需參與任何日常租客事務',
        ],
        teamDuties: [
          '自費負責室內空間改造、家具家電配置與日常維修保養',
          '全權承擔招租空置風險、營運開支與租金定價波動',
          '按時向投資方支付協定租金，合約期滿依約交還物業',
        ],
        settlement:
          '雙方簽訂標準整棟長租協議，按月或按季固定轉帳予投資方，收益與二房東端空置率完全脫鉤。',
        timeline: [
          '第 1 週：實地勘察與包租定價評估',
          '第 2 週：簽訂整棟長租合約與免租期條款',
          '第 3–6 週：佳寓出資改造並上線營運',
          '長期：按月/季穩定收取固定大業主租金',
        ],
      },
    },
    {
      id: 'joint_venture',
      badge: '輕資產切入 / 品牌孵化',
      highlight: false,
      title: '模式三：單套合租入股 / 品牌加盟孵化',
      subtitle: '靈活門檻驗證模型，或輸出標準化品牌與系統賦能',
      feeStructure: '單套合租：淨利潤 30% 服務費｜加盟：品牌授權及孵化費',
      riskBearer: '按出資比例等份入股、成本實報實銷，風險共擔',
      targetAsset: '大學周邊單套房源（首年中介及家具投入約 HK$3–6 萬）',
      cashflow: '宿舍費全年預繳，年度運營約 HK$30,000 / 套',
      highlights: [
        '起步資金靈活，適合先以輕資產實測團隊運營與獲客能力',
        '完整輸出佳寓裝修標準、銷售話術與數碼化管理系統',
        '跑通單套後可無縫升級至整棟全權委託合作',
      ],
      details: {
        bestFor:
          '希望先以小額資金（單套約 HK$3–6 萬起步）驗證團隊實戰能力，或手上有零散房源尋求標準化託管的合作夥伴',
        investorDuties: [
          '按出資比例分攤首年中介、按金及家具啟動費（約 HK$30,000–60,000 / 套）',
          '與團隊按股權/出資比例共同承擔單套營運盈虧',
          '項目成本實報實銷，透過系統檢視單套收支明細',
        ],
        teamDuties: [
          '負責大學周邊精準選盤、談價、軟裝配置與滿租招客',
          '負責全年清潔、管家、維護（年度運營約 HK$30,000 / 套）',
          '輸出完整品牌形象、標準合約與 ERP 系統（加盟孵化方案）',
        ],
        settlement:
          '租客全年預繳宿舍費 ➔ 扣除大業主租金與實報實銷營運成本後，提取淨利潤 30% 作為團隊服務費，其餘按股比即時分紅。',
        timeline: [
          '第 1 週：確認投資份額與大學周邊選盤',
          '第 2 週：簽約落盤與標準化家具進場',
          '第 3 週：對接學生客群快速收訂滿租',
          '年度：全年預繳回籠資金，跑通後升級整棟',
        ],
      },
    },
  ];

  const activeModelObj =
    cooperationModels.find((m) => m.id === selectedModel) || cooperationModels[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-emerald-200 selection:text-slate-900">
      {/* ==================================================================== */}
      {/* 1. 頂部簡報導航列 (Sticky Navbar，列印時自動隱藏) */}
      {/* ==================================================================== */}
      <header className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 text-white print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center font-black text-slate-950 shadow-lg">
              佳
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black tracking-tight text-base">佳寓 Prime Living</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  港灣之家旗下品牌
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">www.primelivinghk.com</p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-bold text-slate-300">
            <a href="#metrics" className="hover:text-emerald-400 transition">
              核心實績
            </a>
            <a href="#models" className="hover:text-emerald-400 transition">
              三種合作模式
            </a>
            <a href="#simulator" className="hover:text-emerald-400 transition">
              整棟收益實測
            </a>
            <a href="#risk" className="hover:text-emerald-400 transition">
              抗風險壁壘
            </a>
            <a href="#team" className="hover:text-emerald-400 transition">
              組織架構
            </a>
          </nav>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md transition active:scale-95 cursor-pointer"
          >
            <Printer size={14} /> 匯出簡報 PDF
          </button>
        </div>
      </header>

      {/* ==================================================================== */}
      {/* 2. Hero 主視覺與已驗證核心數據 (Executive Summary) */}
      {/* ==================================================================== */}
      <section
        id="metrics"
        className="relative bg-slate-900 text-white overflow-hidden border-b border-slate-800"
      >
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-24 -right-24 w-96 h-96 bg-emerald-500/15 rounded-full blur-3xl" />
          <div className="absolute bottom-0 left-1/4 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs font-bold mb-5">
              <Sparkles size={13} /> 2026 整棟式公寓投資合作演釋 · 商業機密簡報
            </div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
              身在香港，心安佳寓
              <span className="block text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300 mt-2">
                把整棟物業轉化為高週轉、零壞賬的現金流資產
              </span>
            </h1>
            <p className="mt-5 text-slate-300 text-sm sm:text-base leading-relaxed">
              深耕香港青年與內地生居住市場 7 年，從「港灣之家」學生公寓到專注老宅與整棟別墅煥新的「佳寓 Prime Living」。
              這不是商業預測，而是已經在 500 間房源上跑通、正在發生的正向現金流模型。
            </p>
          </div>

          {/* 已驗證運營數據 4 格卡片 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
            {[
              {
                label: '在運營房源規模',
                value: '500',
                unit: '間',
                sub: '已驗證可複製標準化模型',
                accent: 'text-white',
              },
              {
                label: '當前實際入住率',
                value: '100%',
                unit: '',
                sub: '旺季供不應求，全年極低空置',
                accent: 'text-emerald-400',
              },
              {
                label: '系統平均月租金',
                value: 'HK$9,000',
                unit: '/月',
                sub: '租金多數全年預繳入帳',
                accent: 'text-amber-300',
              },
              {
                label: '單房年淨收入實績',
                value: 'HK$30,000',
                unit: '/年',
                sub: '單棟保守口徑 HK$24,000/房',
                accent: 'text-emerald-300',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-slate-800/70 backdrop-blur-sm border border-slate-700/80 rounded-2xl p-5 shadow-lg"
              >
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  {kpi.label}
                </p>
                <p className={`text-2xl sm:text-3xl font-black font-mono mt-2 ${kpi.accent}`}>
                  {kpi.value}
                  <span className="text-sm font-bold text-slate-400 ml-1">{kpi.unit}</span>
                </p>
                <p className="text-xs text-slate-400 mt-2">{kpi.sub}</p>
              </div>
            ))}
          </div>

          {/* 七年品牌演進時間軸 (2019 -> 2023 -> 2025) */}
          <div className="mt-12 pt-8 border-t border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                year: '2019 年底',
                title: '起點 · 從學生公寓起步',
                desc: '港灣之家誕生，聚焦在港內地學生住宿痛點，以「拎包入住」重新定義租住體驗。',
              },
              {
                year: '2023 年',
                title: '擴張 · 業務高速增長',
                desc: '房源規模與運營體系同步成型，沉澱多年口碑與高校社團信任資產，打磨出標準化模型。',
              },
              {
                year: '2025 年 — 至今',
                title: '升級 · 旗下品牌佳寓誕生',
                desc: '專注老宅煥新與整棟別墅改造運營，導入全棧數碼化 ERP 系統，延伸至多元居住場景。',
              },
            ].map((step) => (
              <div key={step.year} className="relative pl-4 border-l-2 border-amber-400/70">
                <span className="text-xs font-mono font-black text-amber-300">{step.year}</span>
                <h3 className="text-sm font-bold text-white mt-1">{step.title}</h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 3. 市場剛需與雙品牌協同 (Problem & Dual-Brand Positioning) */}
      {/* ==================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-7 flex flex-col justify-between shadow-xl">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                Brand Positioning · 品牌定位
              </span>
              <h2 className="text-2xl font-black mt-2">佳寓 —— 港灣之家旗下品牌</h2>
              <p className="text-xs text-emerald-400 font-bold mt-1">
                專注老宅與整棟別墅，重塑在港居住質感
              </p>
              <p className="text-sm text-slate-300 mt-4 leading-relaxed">
                以「空間改造 + 在地深度運營」為核心，挖掘香港老建築與整棟物業的空間溢價能力，
                兼顧居住私密性與規模化管理效率；共享港灣之家既有的團隊、獲客渠道與運營體系，讓新整棟項目從第一天起就站在高起點。
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-6 pt-5 border-t border-slate-800 text-center">
              <div className="bg-slate-800/80 rounded-xl p-2.5">
                <p className="text-xs font-black text-amber-300">老宅煥新</p>
                <p className="text-[10px] text-slate-400 mt-0.5">空間價值重塑</p>
              </div>
              <div className="bg-slate-800/80 rounded-xl p-2.5">
                <p className="text-xs font-black text-emerald-300">整棟規模</p>
                <p className="text-[10px] text-slate-400 mt-0.5">效率與私密並重</p>
              </div>
              <div className="bg-slate-800/80 rounded-xl p-2.5">
                <p className="text-xs font-black text-sky-300">雙引擎變現</p>
                <p className="text-[10px] text-slate-400 mt-0.5">公寓+增值平台</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                tag: '痛點 01 · 住得難',
                title: '消除找房踩坑與不安心',
                pain: '人生地不熟、房源真假難辨、合約條款複雜，最怕付錢卻住不安心。',
                solution: '全套標準化拎包入住、透明合約與打厘印合規流程、24H 管家跟進。',
                color: 'border-t-amber-500',
              },
              {
                tag: '痛點 02 · 融得難',
                title: '打破社交斷層，提升續租率',
                pain: '課堂之外缺少在地連接，社團與生活資訊差，久了仍像過客。',
                solution: '高黏度青年社群與線下活動，將租客轉化為口碑推薦節點，大幅降低獲客成本。',
                color: 'border-t-emerald-500',
              },
              {
                tag: '痛點 03 · 留得難',
                title: '公寓 + 平台雙引擎增值',
                pain: '實習內推、升學與專優才路徑分散，優質人才難以留港發展。',
                solution: '租金是入口，留學申請、身份規劃與求職培訓是增值層，單房產生多元收益。',
                color: 'border-t-blue-600',
              },
            ].map((item) => (
              <div
                key={item.tag}
                className={`bg-white rounded-2xl border border-slate-200 border-t-4 ${item.color} p-5 shadow-sm flex flex-col justify-between`}
              >
                <div>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    {item.tag}
                  </span>
                  <h3 className="text-base font-black text-slate-800 mt-1">{item.title}</h3>
                  <p className="text-xs text-slate-500 mt-2.5 leading-relaxed">{item.pain}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <p className="text-xs font-bold text-slate-700 leading-relaxed">
                    <span className="text-emerald-600">佳寓解法：</span>
                    {item.solution}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 4. 三種合作模式互動對比 + 點擊動態結構拆解面板 */}
      {/* ==================================================================== */}
      <section id="models" className="bg-white border-y border-slate-200 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <span className="text-xs font-black uppercase tracking-widest text-emerald-600">
                Cooperation Models · 合作方案
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                三種靈活合作路徑，同一套高標準運營體系
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                點擊下方任意卡片，即時展開該模式的雙方權責、資金結算節點與落地時間表。
              </p>
            </div>
          </div>

          {/* 三張可點擊切換的合作模式卡片 */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {cooperationModels.map((model) => {
              const isSelected = selectedModel === model.id;
              return (
                <div
                  key={model.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedModel(model.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedModel(model.id);
                    }
                  }}
                  className={`relative rounded-3xl p-6 cursor-pointer transition-all flex flex-col justify-between border-2 ${
                    model.highlight
                      ? isSelected
                        ? 'bg-slate-900 text-white border-emerald-500 shadow-2xl scale-[1.01]'
                        : 'bg-slate-900 text-white border-slate-800 hover:border-emerald-500/60 shadow-xl'
                      : isSelected
                      ? 'bg-emerald-50/60 text-slate-900 border-emerald-600 shadow-lg scale-[1.01]'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                          model.highlight
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {model.badge}
                      </span>
                      {model.highlight && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                          <Award size={13} /> 推薦首選
                        </span>
                      )}
                    </div>

                    <h3 className="text-lg font-black leading-snug">{model.title}</h3>
                    <p
                      className={`text-xs mt-1.5 ${
                        model.highlight ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {model.subtitle}
                    </p>

                    <div
                      className={`mt-4 pt-4 border-t space-y-2.5 text-xs ${
                        model.highlight ? 'border-slate-800' : 'border-slate-200'
                      }`}
                    >
                      <div>
                        <span className={model.highlight ? 'text-slate-400' : 'text-slate-500'}>
                          收費模式：
                        </span>
                        <span className="font-bold block mt-0.5">{model.feeStructure}</span>
                      </div>
                      <div>
                        <span className={model.highlight ? 'text-slate-400' : 'text-slate-500'}>
                          盈虧歸屬：
                        </span>
                        <span
                          className={`font-bold block mt-0.5 ${
                            model.highlight ? 'text-amber-300' : 'text-slate-800'
                          }`}
                        >
                          {model.riskBearer}
                        </span>
                      </div>
                    </div>

                    <ul className="mt-4 space-y-2">
                      {model.highlights.map((pt, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs leading-relaxed">
                          <CheckCircle2
                            size={14}
                            className={`shrink-0 mt-0.5 ${
                              model.highlight ? 'text-emerald-400' : 'text-emerald-600'
                            }`}
                          />
                          <span className={model.highlight ? 'text-slate-200' : 'text-slate-700'}>
                            {pt}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-4 border-t border-dashed border-current/15 flex items-center justify-between text-xs font-bold">
                    <span className={model.highlight ? 'text-emerald-400' : 'text-emerald-700'}>
                      {isSelected ? '✓ 當前展開檢視中' : '點擊展開結構細節'}
                    </span>
                    <ArrowRight size={14} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* ★ 點擊卡片後即時切換的「結構細節展開面板」 */}
          <div
            key={activeModelObj.id}
            className="mt-6 bg-slate-900 text-white rounded-3xl p-6 sm:p-7 border border-slate-800 shadow-xl transition-all"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    結構細節拆解 · Structure Breakdown
                  </span>
                  <span className="text-xs font-bold text-amber-300">{activeModelObj.badge}</span>
                </div>
                <h3 className="text-xl font-black text-white">{activeModelObj.title}</h3>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  <span className="text-emerald-400 font-bold">最適合對象：</span>
                  {activeModelObj.details.bestFor}
                </p>
              </div>

              <a
                href="#simulator"
                className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition shadow-md"
              >
                <Calculator size={14} /> 進入下方實時收益試算 <ArrowRight size={14} />
              </a>
            </div>

            {/* 雙方權責分工對照 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
              <div className="bg-slate-800/70 border border-slate-700/80 rounded-2xl p-4">
                <h4 className="text-xs font-black text-amber-300 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <Briefcase size={14} /> 投資方權責與權益
                </h4>
                <ul className="space-y-2 text-xs text-slate-200">
                  {activeModelObj.details.investorDuties.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <CheckCircle2 size={14} className="text-amber-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-slate-800/70 border border-slate-700/80 rounded-2xl p-4">
                <h4 className="text-xs font-black text-emerald-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <Users size={14} /> 佳寓團隊全權執行範圍
                </h4>
                <ul className="space-y-2 text-xs text-slate-200">
                  {activeModelObj.details.teamDuties.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* 資金結算路徑 + 4 步落地時間軸 */}
            <div className="mt-4 p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-xs">
              <p className="text-slate-300 leading-relaxed">
                <span className="text-emerald-400 font-black">💰 資金與結算機制：</span>
                {activeModelObj.details.settlement}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mt-4 pt-4 border-t border-slate-800">
                {activeModelObj.details.timeline.map((step, i) => (
                  <div
                    key={i}
                    className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-[11px] font-bold text-slate-200"
                  >
                    <span className="text-emerald-400 font-mono mr-1.5">0{i + 1}</span>
                    {step}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 結構化條款對比表 */}
          <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200 shadow-sm">
            <table className="w-full text-left text-xs border-collapse min-w-[720px]">
              <thead className="bg-slate-100 text-slate-600 uppercase font-black">
                <tr>
                  <th className="p-3.5 w-36">核心維度</th>
                  <th className="p-3.5 bg-emerald-50 text-emerald-900 border-x border-emerald-200">
                    ★ 方案一：整棟深度全權管理（首推）
                  </th>
                  <th className="p-3.5">方案二：整棟包租承租</th>
                  <th className="p-3.5">方案三：單套合租 / 品牌孵化</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                <tr>
                  <td className="p-3.5 font-bold text-slate-600">房源形態</td>
                  <td className="p-3.5 bg-emerald-50/40 font-bold text-slate-900 border-x border-emerald-100">
                    整棟 / 整層式（約 10 間房起）
                  </td>
                  <td className="p-3.5 text-slate-700">整棟 / 整層式</td>
                  <td className="p-3.5 text-slate-700">大學周邊單套合租 / 加盟項目</td>
                </tr>
                <tr>
                  <td className="p-3.5 font-bold text-slate-600">管理收費</td>
                  <td className="p-3.5 bg-emerald-50/40 font-bold text-emerald-700 border-x border-emerald-100">
                    基礎管理費 + 達標獎勵費（比例制）
                  </td>
                  <td className="p-3.5 text-slate-700">固定承租租金，無額外管理費</td>
                  <td className="p-3.5 text-slate-700">淨利潤 30% 服務費（成本實報實銷）</td>
                </tr>
                <tr>
                  <td className="p-3.5 font-bold text-slate-600">盈虧與資產權</td>
                  <td className="p-3.5 bg-emerald-50/40 font-bold text-slate-900 border-x border-emerald-100">
                    盈虧歸投資方，盡享租金上行與物業升值紅利
                  </td>
                  <td className="p-3.5 text-slate-700">運營盈虧歸管理方，投資方領固定回報</td>
                  <td className="p-3.5 text-slate-700">按出資比例共擔盈虧</td>
                </tr>
                <tr>
                  <td className="p-3.5 font-bold text-slate-600">現金流特徵</td>
                  <td className="p-3.5 bg-emerald-50/40 font-bold text-slate-900 border-x border-emerald-100">
                    租金多數全年預繳，零收賬風險
                  </td>
                  <td className="p-3.5 text-slate-700">按合約期穩定收租</td>
                  <td className="p-3.5 text-slate-700">宿舍費全年預繳，年度運營約 HK$3 萬</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 5. 整棟深度全權管理：動態收益與抗風險壓力測試模擬器 (Live Simulator) */}
      {/* ==================================================================== */}
      <section id="simulator" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-black uppercase tracking-widest text-blue-600 flex items-center gap-1.5">
              <Calculator size={14} /> Interactive Financial Model · 現場實時測算
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
              整棟全權委託管理：動態盈利與壓力測試演釋
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              現場可即時調整房數、月租、管理費比例與入住率，即時驗證投資方淨現金流與抗風險底線。
            </p>
          </div>

          <div className="inline-flex bg-slate-200/80 p-1 rounded-xl shrink-0 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setAssetHoldMode('buy')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                assetHoldMode === 'buy'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              購置整棟物業 (資產持有)
            </button>
            <button
              type="button"
              onClick={() => setAssetHoldMode('lease')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                assetHoldMode === 'lease'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              整棟承租改造 (輕資產)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* 左側：互動參數控制台 */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-black text-sm text-slate-800 flex items-center gap-2">
                <Sliders size={16} className="text-emerald-600" /> 調整項目參數
              </h3>
              <button
                type="button"
                onClick={() => {
                  setRoomCount(10);
                  setAvgMonthlyRent(9000);
                  setOccupancyRate(100);
                  setBaseFeeRate(15);
                  setBonusFeeRate(5);
                  setAnnualOpexPerRoom(3000);
                  setPropertyCapexWan(1500);
                  setMasterMonthlyRent(48000);
                  setRenovationCapexWan(40);
                }}
                className="text-[11px] font-bold text-slate-400 hover:text-blue-600 transition cursor-pointer"
              >
                重設為單棟標準值
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold mb-1.5">
                <span className="text-slate-600">整棟改造房間數</span>
                <span className="font-mono text-slate-900">{roomCount} 間房</span>
              </div>
              <input
                type="range"
                min={4}
                max={40}
                step={1}
                value={roomCount}
                onChange={(e) => setRoomCount(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold mb-1.5">
                <span className="text-slate-600">單房平均月租金</span>
                <span className="font-mono text-slate-900">{formatHKD(avgMonthlyRent)} / 月</span>
              </div>
              <input
                type="range"
                min={5000}
                max={16000}
                step={500}
                value={avgMonthlyRent}
                onChange={(e) => setAvgMonthlyRent(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
              <div className="flex justify-between text-xs font-bold mb-1.5">
                <span className="text-amber-900 flex items-center gap-1">
                  <AlertTriangle size={13} className="text-amber-600" /> 入住率壓力測試
                </span>
                <span className="font-mono font-black text-amber-800">{occupancyRate}%</span>
              </div>
              <input
                type="range"
                min={75}
                max={100}
                step={1}
                value={occupancyRate}
                onChange={(e) => setOccupancyRate(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
              <p className="text-[10px] text-amber-700 mt-1">
                當前實際入住率 100%；下調此滑桿可即時測試極端市況下的安全邊際。
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex justify-between text-[11px] font-bold mb-1">
                  <span className="text-slate-600">基礎管理費</span>
                  <span className="font-mono text-emerald-700">{baseFeeRate}%</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={25}
                  step={1}
                  value={baseFeeRate}
                  onChange={(e) => setBaseFeeRate(Number(e.target.value))}
                  className="w-full accent-slate-800 cursor-pointer"
                />
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex justify-between text-[11px] font-bold mb-1">
                  <span className="text-slate-600">滿租獎勵費</span>
                  <span className="font-mono text-amber-600">{bonusFeeRate}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={15}
                  step={1}
                  value={bonusFeeRate}
                  onChange={(e) => setBonusFeeRate(Number(e.target.value))}
                  className="w-full accent-slate-800 cursor-pointer"
                />
                <p className="text-[9px] text-slate-400 mt-0.5">入住率 ≥95% 方觸發</p>
              </div>
            </div>

            {assetHoldMode === 'buy' ? (
              <div>
                <div className="flex justify-between text-xs font-bold mb-1.5">
                  <span className="text-slate-600">整棟物業購置及改造總投入</span>
                  <span className="font-mono text-slate-900">
                    HK${propertyCapexWan.toLocaleString()} 萬
                  </span>
                </div>
                <input
                  type="range"
                  min={500}
                  max={5000}
                  step={50}
                  value={propertyCapexWan}
                  onChange={(e) => setPropertyCapexWan(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1.5">
                    <span className="text-slate-600">整棟承租月租成本 (付大業主)</span>
                    <span className="font-mono text-slate-900">
                      {formatHKD(masterMonthlyRent)} / 月
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20000}
                    max={250000}
                    step={2000}
                    value={masterMonthlyRent}
                    onChange={(e) => setMasterMonthlyRent(Number(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1.5">
                    <span className="text-slate-600">裝修、家具及前期啟動費</span>
                    <span className="font-mono text-slate-900">
                      HK${renovationCapexWan.toLocaleString()} 萬
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={200}
                    step={5}
                    value={renovationCapexWan}
                    onChange={(e) => setRenovationCapexWan(Number(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 右側：即時 P&L 測算結果與三檔壓力測試 */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-800">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
                    Investor Net Return · 投資方實得年度淨現金流
                  </span>
                  <div
                    className={`text-3xl sm:text-4xl font-black font-mono mt-1 ${
                      liveResult.investorNetCashflow >= 0 ? 'text-white' : 'text-rose-400'
                    }`}
                  >
                    {formatHKDExact(liveResult.investorNetCashflow)}
                    <span className="text-sm font-bold text-slate-400 ml-1.5">/ 年</span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="bg-slate-800 border border-slate-700 rounded-2xl px-4 py-2.5 text-right">
                    <p className="text-[10px] text-slate-400 font-bold">
                      {assetHoldMode === 'buy' ? '淨租金年化回報' : '首年資金回報率'}
                    </p>
                    <p
                      className={`text-xl font-black font-mono ${
                        liveResult.annualYieldPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {liveResult.annualYieldPercent}%
                    </p>
                  </div>
                  {assetHoldMode === 'lease' && (
                    <div className="bg-slate-800 border border-slate-700 rounded-2xl px-4 py-2.5 text-right">
                      <p className="text-[10px] text-slate-400 font-bold">預估回本週期</p>
                      <p className="text-xl font-black font-mono text-amber-300">
                        {liveResult.paybackYears ? `${liveResult.paybackYears} 年` : 'N/A'}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 text-xs">
                <div className="bg-slate-800/70 rounded-xl p-3">
                  <p className="text-slate-400 text-[10px] font-bold">年度租金毛收入</p>
                  <p className="font-mono font-black text-sm text-white mt-1">
                    {formatHKD(liveResult.grossAnnualRevenue)}
                  </p>
                </div>
                <div className="bg-slate-800/70 rounded-xl p-3">
                  <p className="text-slate-400 text-[10px] font-bold">
                    佳寓管理費 ({baseFeeRate}%
                    {liveResult.isBonusTriggered ? `+${bonusFeeRate}%` : ''})
                  </p>
                  <p className="font-mono font-black text-sm text-amber-300 mt-1">
                    -{formatHKD(liveResult.totalManagementFee)}
                  </p>
                </div>
                <div className="bg-slate-800/70 rounded-xl p-3">
                  <p className="text-slate-400 text-[10px] font-bold">營運維護開支</p>
                  <p className="font-mono font-black text-sm text-slate-300 mt-1">
                    -{formatHKD(liveResult.annualOpex)}
                  </p>
                </div>
                <div className="bg-slate-800/70 rounded-xl p-3">
                  <p className="text-slate-400 text-[10px] font-bold">單房年淨利貢獻</p>
                  <p className="font-mono font-black text-sm text-emerald-400 mt-1">
                    {formatHKD(liveResult.profitPerRoomAnnual)}
                  </p>
                </div>
              </div>

              {assetHoldMode === 'lease' && (
                <div className="mt-3 px-3 py-2 rounded-xl bg-slate-800/50 border border-slate-700/70 flex justify-between text-xs">
                  <span className="text-slate-400">整棟大業主年度租金成本</span>
                  <span className="font-mono font-bold text-rose-300">
                    -{formatHKD(liveResult.masterLeaseAnnual)}
                  </span>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h4 className="font-black text-xs text-slate-800 flex items-center gap-1.5">
                  <BarChart3 size={15} className="text-blue-600" /> 抗風險壓力測試對比表（入住率敏感度）
                </h4>
                <span className="text-[10px] font-bold text-slate-400">
                  入住率 &lt;95% 自動免收獎勵管理費
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-white text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="p-3 pl-5">情境假設</th>
                      <th className="p-3 text-right">年度毛收入</th>
                      <th className="p-3 text-right">管理費總額</th>
                      <th className="p-3 text-right">投資方淨現金流</th>
                      <th className="p-3 text-right pr-5">年化回報</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stressScenarios.map((sc, idx) => (
                      <tr
                        key={sc.occPercent}
                        className={idx === 0 ? 'bg-emerald-50/40 font-bold' : ''}
                      >
                        <td className="p-3 pl-5">
                          <span className="font-bold text-slate-800">{sc.occPercent}% 入住率</span>
                          <span className="ml-2 text-[10px] text-slate-400">
                            {idx === 0
                              ? '（當前實績）'
                              : idx === 1
                              ? '（保守預估）'
                              : '（極端壓力）'}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono text-slate-700">
                          {formatHKD(sc.grossAnnualRevenue)}
                        </td>
                        <td className="p-3 text-right font-mono text-amber-700">
                          {formatHKD(sc.totalManagementFee)}
                        </td>
                        <td
                          className={`p-3 text-right font-mono font-black ${
                            sc.investorNetCashflow >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {formatHKD(sc.investorNetCashflow)}
                        </td>
                        <td className="p-3 text-right pr-5 font-mono font-black text-slate-800">
                          {sc.annualYieldPercent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 6. 四大抗風險能力與 PropTech 系統護城河 */}
      {/* ==================================================================== */}
      <section id="risk" className="bg-slate-900 text-white py-14 border-y border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <span className="text-xs font-black uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
              <ShieldCheck size={15} /> Risk Management &amp; Tech Moat · 抗風險能力
            </span>
            <h2 className="text-2xl sm:text-3xl font-black mt-1">
              投資方最關心的 4 大風險，我們用制度與自研系統封堵
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: Landmark,
                title: '全年預繳現金流',
                tag: '零壞賬風險',
                desc: '面向在港留學生與青年客群，租金多數採全年或半年預繳制度，開學前即鎖定整年現金流，徹底消除拖欠與收賬風險。',
              },
              {
                icon: Cpu,
                title: '自研全棧 ERP 系統',
                tag: '財務透明防呆',
                desc: '自主研發資產結算中心與房源戰情地圖：即時監控欠款與證件、自動化銀行結單對賬、防重複入賬機制，投資方隨時查帳。',
              },
              {
                icon: FileCheck2,
                title: '全流程合規與打厘印',
                tag: '法務零死角',
                desc: '租客端 KYC 實名認證、電子與實體合約存證、一鍵匯出香港稅務局 BTD 印花稅 XML 批量打厘印，合規運作保障業主權益。',
              },
              {
                icon: Layers,
                title: '多部門生態導流閉環',
                tag: '抗空置壁壘',
                desc: '留學申請、身份規劃、求職培訓三大獨立部門自帶精準客源，搭配高校社團口碑沉澱，旺季極速清盤，維持高入住率。',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="bg-slate-800/70 border border-slate-700/80 rounded-2xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
                        <Icon size={20} />
                      </div>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded bg-slate-700 text-amber-300">
                        {card.tag}
                      </span>
                    </div>
                    <h3 className="text-base font-black text-white">{card.title}</h3>
                    <p className="text-xs text-slate-300 mt-2.5 leading-relaxed">{card.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 7. 成熟組織架構與即戰力團隊 */}
      {/* ==================================================================== */}
      <section id="team" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-xs font-black uppercase tracking-widest text-emerald-600">
            Organization Structure · 即戰力團隊
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
            六大職能部門協同，接手整棟項目可立即啟動
          </h2>
          <p className="text-sm text-slate-500 mt-1.5">
            從拓盤、裝修、銷售、日常管家到 IT 系統與增值導流，全部由內部全職成熟團隊負責，無需從零組建。
          </p>
        </div>

        {/* 決策層：總經理 SUEY */}
        <div className="flex justify-center mb-6">
          <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl px-8 py-4 text-center shadow-sm max-w-md w-full">
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-700">
              決策層 · Executive
            </span>
            <h3 className="text-xl font-black text-slate-900 mt-0.5">總經理 · SUEY</h3>
            <p className="text-xs text-slate-600 mt-1">統籌公司整體經營與管理決策</p>
          </div>
        </div>

        {/* 六大部門網格 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1. 公寓運營部 */}
          <div className="bg-white border-2 border-blue-200 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-black text-slate-900 text-base">公寓運營部</h4>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white">
                公寓業務
              </span>
            </div>
            <p className="text-xs font-bold text-slate-500 mb-3">負責人 · 東東</p>
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <span className="font-bold text-slate-800 block">公寓管理組</span>
                <span className="text-slate-500 text-[11px]">組長 · 東東</span>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <span className="font-bold text-slate-800 block">銷售組</span>
                <span className="text-slate-500 text-[11px]">組長 · CHOLE、尹聰</span>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <span className="font-bold text-slate-800 block">裝修等後勤組</span>
                <span className="text-slate-500 text-[11px]">組長 · 秀姐</span>
              </div>
            </div>
          </div>

          {/* 2. 業務拓展部 */}
          <div className="bg-white border-2 border-blue-200 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-black text-slate-900 text-base">業務拓展部</h4>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white">
                公寓業務
              </span>
            </div>
            <p className="text-xs font-bold text-slate-500 mb-3">負責人 · JOYCE</p>
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <span className="font-bold text-slate-800 block">房源拓展組</span>
                <span className="text-slate-500 text-[11px]">組長 · PHILIP</span>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <span className="font-bold text-slate-800 block">外聯組</span>
                <span className="text-slate-500 text-[11px]">組長 · SUEY（兼）</span>
              </div>
            </div>
          </div>

          {/* 3. 行政技術部 */}
          <div className="bg-white border-2 border-slate-300 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-black text-slate-900 text-base">行政技術部</h4>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-700 text-white">
                中台支持
              </span>
            </div>
            <p className="text-xs font-bold text-slate-500 mb-3">負責人 · CHARLES</p>
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="font-bold text-slate-800 block">行政管理組</span>
                <span className="text-slate-500 text-[11px]">組長 · 阿強</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="font-bold text-slate-800 block">IT 及系統支持組</span>
                <span className="text-slate-500 text-[11px]">組長 · CHARLES（兼）</span>
              </div>
            </div>
          </div>

          {/* 4~6. 三大生態導流獨立業務部門 */}
          {[
            {
              name: '留學申請部',
              lead: 'SUEY',
              desc: '前端升學導流，源頭鎖定來港內地生剛性租房需求',
            },
            {
              name: '身份規劃部',
              lead: '子佳',
              desc: '高才/優才/專才家庭與青年客戶對接，延伸整棟高端客群',
            },
            {
              name: '求職培訓部',
              lead: '天陽',
              desc: '實習與就業陪跑服務，提升在港留存率與續租黏度',
            },
          ].map((dept) => (
            <div
              key={dept.name}
              className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-black text-slate-900 text-base">{dept.name}</h4>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    獨立業務部門
                  </span>
                </div>
                <p className="text-xs font-bold text-emerald-700">負責人（組長）· {dept.lead}</p>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">{dept.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 8. 頁尾：官方域名與機密聲明 */}
      {/* ==================================================================== */}
      <footer className="bg-slate-950 text-slate-400 py-8 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-white font-bold">
            <Building2 size={16} className="text-emerald-400" />
            佳寓 Prime Living · 港灣之家旗下品牌
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1 font-mono text-emerald-400 font-bold">
              <Globe size={13} /> www.primelivinghk.com
            </span>
            <span className="text-slate-600">|</span>
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Lock size={12} /> 僅供投資合作洽談演釋使用
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
