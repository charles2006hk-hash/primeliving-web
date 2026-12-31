// lib/contractTemplate2026.ts

// ============================================================================
// 1. 整數「分 (Cents)」精算工具：避免租金、清潔費與分期加總出現 IEEE-754 浮點數誤差
// ============================================================================
export const toCents = (val: number | string | null | undefined): number => {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? Math.round(val * 100) : 0;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
};

export const fromCents = (cents: number): number => Number((cents / 100).toFixed(2));

export const formatHKD = (amount: number | string | null | undefined): string =>
  fromCents(toCents(amount)).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export function formatChineseDateParts(isoDate?: string): {
  y: string;
  m: string;
  d: string;
  full: string;
} {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate.trim())) {
    return { y: '202___', m: '____', d: '____', full: '202___ 年 ____ 月 ____ 日' };
  }
  const [y, m, d] = isoDate.trim().split('-');
  return { y, m, d, full: `${y} 年 ${m} 月 ${d} 日` };
}

/**
 * 依房屋簡稱、起租日 (YYMMDD)、房號與簽約日 (YYMMDD) 產生標準合約編號
 * 範例：CY270203C261227
 */
export function buildContractRefNo(params: {
  propertyName?: string;
  roomName?: string;
  startDate?: string;    // YYYY-MM-DD
  contractDate?: string; // YYYY-MM-DD
}): string {
  const prop = (params.propertyName || '').trim();
  const roomRaw = (params.roomName || '').trim();

  let propCode = 'JY';
  if (prop.includes('翠怡')) propCode = 'CY';
  else if (prop.includes('太湖')) propCode = 'TH';
  else if (prop.includes('新達') || prop.includes('新达')) propCode = 'XD';
  else if (prop.includes('大埔')) propCode = 'TP';
  else if (prop.includes('八號') || prop.includes('八号')) propCode = 'BH';
  else if (prop.includes('美菱')) propCode = 'ML';
  else if (prop.includes('美豐') || prop.includes('美丰')) propCode = 'MF';
  else {
    const ascii = prop.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (ascii) propCode = ascii.slice(0, 3);
  }

  let roomCode = 'ALL';
  const roomMatch = roomRaw.match(/([A-Za-z0-9]+)$/);
  if (roomRaw.includes('整套') || roomRaw.toLowerCase().includes('whole')) {
    roomCode = 'ALL';
  } else if (roomMatch) {
    roomCode = roomMatch[1].toUpperCase();
  }

  const toYYMMDD = (iso?: string, fallback = '261230') => {
    const m = (iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return fallback;
    return `${m[1].slice(2)}${m[2]}${m[3]}`;
  };

  return `${propCode}${toYYMMDD(params.startDate, '270203')}${roomCode}${toYYMMDD(params.contractDate, '261230')}`;
}

// ============================================================================
// 2. 電子合約、預備區核款與條款凍結快照 (ClauseSnapshot) 資料結構定義
// ============================================================================
export type ContractStatus =
  | 'Draft'
  | 'Sent'
  | 'Viewed'
  | 'Signed_Pending_Approval'
  | 'Activated'
  | 'Signed'
  | 'Voided';

export interface LicenceContractTerms {
  refNo: string;
  contractDate: string;
  tenantId?: string;
  licenseeName: string;
  licenseeIdNo: string;
  licenseeTel: string;
  licenseeWeChat: string;
  licenseeEmail: string;
  propertyId: string;
  propertyName: string;
  buildingBlock: string;
  floor: string;
  flatUnit: string;
  roomId: string;
  roomName: string;
  startDate: string;
  endDate: string;
  monthlyLicenceFee: number;
  cleaningFeeMonthly: number;
  managementFeeMonthly: number;
  utilitiesAllowanceMonthly: number;
  adminFeeHkd: number;
  depositAmount: number;
  depositDueDate: string;
  firstInstallmentAmount: number;
  firstInstallmentDueDate: string;
  secondInstallmentAmount: number;
  secondInstallmentDueDate: string;
  finalInstallmentAmount: number;
  finalInstallmentCutoffYear: string;
  paymentNotes?: string;
}

export interface ContractAuditTrail {
  signedAtIso?: string;
  signerIp?: string;
  signerUserAgent?: string;
  contractSha256?: string;
  lastViewedAtIso?: string;
  viewCount?: number;
}

export interface OfficialBankDetailRow {
  labelZh: string;
  labelEn: string;
  value: string;
}

export interface BilingualClauseItem {
  no: string;
  zh: string;
  en: string;
  renderOfficialBankTableAfter?: boolean;
}

export interface BilingualSection {
  titleZh: string;
  titleEn: string;
  items: BilingualClauseItem[];
}

export interface AnnexSectionItem {
  categoryTitle: string;
  rules: string[];
}

/** 簽署當下凍結於 Firestore 的完整法務條款快照，防止未來雙 Repo 改版造成歷史合約條文漂移 */
export interface ClauseSnapshot {
  templateVersion: string;
  sections: BilingualSection[];
  officialBankDetails: OfficialBankDetailRow[];
  annexIntro: { zh: string; en: string };
  annexSections: AnnexSectionItem[];
}

export interface ContractRecord {
  id: string;
  status: ContractStatus;
  terms: LicenceContractTerms;
  clauseSnapshot?: ClauseSnapshot;
  salesName: string;
  salesEmail?: string;
  signToken?: string;
  editToken?: string;
  signatureDataUrl?: string;
  signedLicenseeName?: string;
  signedLicenseeIdNo?: string;
  signedDate?: string;
  hasReceipt?: boolean;
  receiptUploadedAt?: string;
  receiptNote?: string;
  activatedAt?: string;
  activatedBy?: string;
  activatedPropertyId?: string;
  activatedRoomId?: string;
  activatedTenantId?: string;
  audit?: ContractAuditTrail;
  createdAt?: any;
  updatedAt?: any;
}

export function calculateStandardSchedule(
  monthlyFee: number,
  includeCleaningInInstallments = false,
  cleaningFee = 300,
  managementFee = 0
) {
  const rentCents = toCents(monthlyFee);
  const extraCents = includeCleaningInInstallments
    ? toCents(cleaningFee) + toCents(managementFee)
    : 0;
  const monthlyBaseCents = rentCents + extraCents;

  return {
    depositAmount: fromCents(rentCents * 2),
    firstInstallmentAmount: fromCents(monthlyBaseCents * 3),
    secondInstallmentAmount: fromCents(monthlyBaseCents * 3),
    finalInstallmentAmount: fromCents(monthlyBaseCents * 6),
  };
}

// ============================================================================
// 3. 甲方固定法定資訊與官方收款帳戶表 (第 5.1 條)
// ============================================================================
export const PARTY_A_INFO = {
  companyName: 'PRIME LIVING PROPERTY(HK) MANAGEMENT LIMITED',
  brNo: '80397524',
  brandFooter: '佳寓 Prime Living × HK 港灣之家  |  公寓許用及管理服務協議 (2026 修訂版)',
};

export const OFFICIAL_BANK_DETAILS: OfficialBankDetailRow[] = [
  {
    labelZh: '入帳方名稱',
    labelEn: 'Account Holder',
    value: 'PRIME LIVING PROPERTY(HK) MANAGEMENT LIMITED',
  },
  {
    labelZh: '收款銀行名稱',
    labelEn: 'Bank Name',
    value: 'Hang Seng Bank Limited',
  },
  {
    labelZh: '收款銀行地址',
    labelEn: 'Bank Address',
    value: '83 Des Voeux Road Central Hong Kong',
  },
  {
    labelZh: '帳戶號碼',
    labelEn: 'Account No.',
    value: '305876757883',
  },
  {
    labelZh: '轉數快識別碼',
    labelEn: 'FPS ID',
    value: '131353484',
  },
  {
    labelZh: '國際匯款代碼',
    labelEn: 'SWIFT Code',
    value: 'HASEHKHH',
  },
  {
    labelZh: '公司地址',
    labelEn: 'Company Address',
    value: 'FLATRM11 BLK B 22F, NEW TRADE PLAZA, 6 ON PING STREET, SHA TIN, HONG KONG',
  },
  {
    labelZh: '人民幣指定帳戶（僅限押金，需口头同意）',
    labelEn: 'RMB Account (Deposit Only, subject to verbal consent)',
    value:
      '戶名 Name：深圳市港湾之家广告传媒有限公司\n銀行 Bank：中国邮政储蓄银行  |  帳號 Account No.：944038010002278940',
  },
];

// ============================================================================
// 4. 主協議雙語條款全文（前言 0.1 至 第十條 10.4）
// ============================================================================
export function getBilingualContractSections(adminFeeHkd = 250): BilingualSection[] {
  const feeStr = String(adminFeeHkd);
  return [
    {
      titleZh: '前言 背景與授權性質',
      titleEn: 'RECITALS & NATURE OF LICENCE',
      items: [
        {
          no: '0.1',
          zh: '甲方為上述公寓之合法單位管理者。乙方向甲方申請入住該公寓內之指定許用房間，並同意嚴格遵守本協議及附件一之所有條款及規則。',
          en: 'Party A is the lawful manager of the Apartment. Party B applies to occupy the designated Licensed Room and agrees to strictly observe all terms herein and the House Rules in Annex 1.',
        },
        {
          no: '0.2',
          zh: '甲方現批予乙方有限、非專屬及不可轉讓之許可使用權（Licence），授權乙方於許用期內居住使用指定之許用房間（或床位），並與公寓內其他合法住戶共用客廳、廚房、洗手間等公共區域及設施。為免生疑，本協議僅構成服務及許可使用關係，並不創設任何土地業權或租賃關係（Tenancy）。',
          en: 'Party A grants Party B a limited, non-exclusive, non-transferable licence to occupy the Licensed Room (or bedspace) during the Licence Period and share common areas and facilities with other authorised residents. For the avoidance of doubt, this Agreement creates a licence and service relationship only and does not create any tenancy or estate in land.',
        },
      ],
    },
    {
      titleZh: '第一條 許用期',
      titleEn: '1. LICENCE PERIOD',
      items: [
        {
          no: '1.1',
          zh: '許用期以首頁摘要表所載起止日期為準。除雙方另行簽署書面協議（如《提前退租及轉讓協議》）外，乙方不可單方面提早終止本協議。',
          en: 'The Licence Period shall be as specified in the Summary Table above. Unless otherwise agreed in writing by both parties (e.g., via an Early Termination & Assignment Agreement), Party B shall not unilaterally terminate this Agreement early.',
        },
      ],
    },
    {
      titleZh: '第二條 甲方責任與協定的客戶服務',
      titleEn: "2. PARTY A'S RESPONSIBILITIES & AGREED SERVICES",
      items: [
        {
          no: '2.1',
          zh: '甲方於許用期內提供基本居住管理、寬頻 Wi-Fi 網絡（實際速度及穩定性受電訊供應商及環境影響，倘因供應商或不可抗力中斷，甲方將協助跟進而不承擔間接損失賠償）、基本公寓傢俱家電（包括床、書桌、衣櫃、冷氣機及公共區域鞋架、冰箱、洗衣機、煮食爐等，統稱「公寓傢俱」）。',
          en: "During the Licence Period, Party A shall provide basic management, Wi-Fi internet (subject to ISP network conditions; Party A shall assist in follow-up upon interruption without liability for indirect loss), and basic furniture and appliances (bed, desk, wardrobe, air-conditioner, and shared shoe rack, refrigerator, washing machine, stove, etc., collectively 'Apartment Furniture').",
        },
        {
          no: '2.2',
          zh: '客戶服務時間為星期一至星期五（香港公眾假期除外）上午 10:00 至下午 6:00，提供電話及官方微信客服支援，涵蓋入住諮詢、帳單查詢及維修申報跟進，惟不包括第 2.1 條所列項目以外之私人物品維修及任何人為損壞。',
          en: 'Customer service is available Monday to Friday (excluding HK public holidays) from 10:00 to 18:00 via phone and official WeChat for residency enquiries, billing, and maintenance follow-up, excluding personal items and any damage caused by human fault.',
        },
        {
          no: '2.3',
          zh: '甲方於許用期內安排每月不少於四（4）次公共空間上門清潔服務（不包括許用房間內部，詳情見附件一）。',
          en: 'Party A shall arrange common-area cleaning at least four (4) times per month during the Licence Period (excluding the interior of the Licensed Room; see Annex 1 for details).',
        },
      ],
    },
    {
      titleZh: '第三條 維修、保養及門禁管理',
      titleEn: '3. MAINTENANCE, SERVICING & ACCESS MANAGEMENT',
      items: [
        {
          no: '3.1',
          zh: '日常家居維修包括公寓傢俱、馬桶、門鎖、電燈泡等因自然損耗引致之維修。凡屬乙方或訪客人為損壞、疏忽或不當使用所致之維修，相關費用全數由責任方承擔，并於十日内有第一次維修現況回復。如乙方多次作出虛假或不合理維修申報，經師傅上門查驗確認設施正常運作無損壞者，甲方有權就重複虛報收取每次港幣 HKD 200 上門檢測費或停止就同一事項跟進。',
          en: 'Routine maintenance covers fair wear and tear of Apartment Furniture, toilets, locks, and light bulbs. Repairs arising from misuse, negligence, or human damage shall be borne by the responsible party, and a first update on the repair status shall be provided within ten (10) days. If Party B repeatedly submits false or unreasonable maintenance requests where the technician confirms normal operation with no damage, Party A may charge HKD 200 per inspection visit for repeated false reports or cease further follow-up on the same matter.',
        },
        {
          no: '3.2',
          zh: '許用期內甲方將安排：(a) 房間滅蟲服務兩（2）次（入住前及夏季各一次，實行日由甲方訂立）；(b) 冷氣機清洗一（1）次（由甲方安排日期，乙方須配合開門）；(c) 每年最多三（3）次免費疏通下水道及排水管服務（超出次數或屬人為倒棄雜物／頭髮淤塞者由住戶自費）；(d) 協助辦理屋苑門禁卡及代辦水電煤開戶與帳單分發。',
          en: "During the Licence Period, Party A shall arrange: (a) pest control twice (pre-check-in and summer, scheduled by Party A); (b) air-conditioner cleaning once (scheduled by Party A with Party B's access cooperation); (c) up to three (3) drain unblocking services per year (excess visits or blockages caused by hair/debris shall be borne by residents); and (d) assistance with access card applications and utility account administration.",
        },
        {
          no: '3.3',
          zh: '公寓門禁卡、住戶證、大門鎖匙、房間鎖匙及信箱鎖匙均屬借用性質，所有權歸甲方。乙方須於退宿或轉讓當日全數歸還；如有遺失或損壞，甲方有權直接從押金扣除賠償費：門禁卡／住戶證每張港幣 HKD 300，普通鎖匙／信箱鎖匙每條港幣 HKD 100。乙方因忘帶或遺失鎖匙向甲方借用公共區域後備鎖匙時，須繳付借用調度費港幣 HKD 200 並於兩（2）日內歸還。',
          en: "Access cards, resident cards, and keys are provided on loan and remain Party A's property. All items must be returned upon check-out or transfer; lost or damaged items shall be deducted from the Deposit at HKD 300 per access/resident card and HKD 100 per key/mailbox key. Borrowing a backup common-area key incurs a dispatch fee of HKD 200 and return within two (2) days.",
        },
      ],
    },
    {
      titleZh: '第四條 許用費用、水電煤、押金及退費安排',
      titleEn: '4. FEES, UTILITIES, DEPOSIT & REFUND',
      items: [
        {
          no: '4.1',
          zh: '乙方須按首頁摘要表之金額及期限繳付許用費用、清潔費（HKD 300／月）及管理費（如有）。水電煤費用按公寓統一預繳包乾補貼額每人每月港幣 HKD 300 計算，須於入住後三（3）日內一次過繳清全年金額；該補貼額可抵消實際水電煤帳單每人每月港幣 HKD 350 以內之費用（實際費用低於 HKD 300 不予退還；如實際帳單平均超過 HKD 350／月／人，超額部分由同單位全體室友均攤補繳，並可從押金扣除）。',
          en: 'Party B shall pay the Licence Fee, cleaning fee (HKD 300/month), and management fee (if any) per the Summary Table. Utilities are charged at a flat prepaid allowance of HKD 300/month/bed (payable annually within 3 days of check-in), covering actual utility bills up to HKD 350/month/bed (non-refundable if actual cost is below HKD 300; any excess above HKD 350/month/bed shall be shared equally among flatmates and may be deducted from the Deposit).',
        },
        {
          no: '4.2',
          zh: '本協議一經簽訂即具約束力。不論乙方為在港留學生或工作人士，如因個人原因、簽證、學業或工作變動未能赴港或提前離港，本協議概不取消，乙方仍須按約履行全部付款義務。',
          en: 'Once executed, this Agreement is strictly binding. Regardless of whether Party B is a student or working professional, inability to arrive in Hong Kong or early departure due to personal, visa, academic, or employment reasons shall not cancel this Agreement, and Party B remains liable for all contractual sums.',
        },
        {
          no: '4.3',
          zh: '提前入住或延期入住申請須於原定日期前至少七（7）個工作天，以書面、官方電郵或官方微信向甲方提出並獲甲方書面確認方為有效（口頭溝通概不作準）。提前／延期上限為四（4）週，收費標準為每週港幣 HKD 2,000（不足一週按一週計），所有費用須於入住前繳清。如因前任住客尚未退房導致未能提供原定房間，甲方將按最近距離及同類房型原則安排過渡房間。',
          en: 'Early or delayed check-in requests must be submitted at least seven (7) working days in advance and confirmed in writing via email or official WeChat (verbal agreements are invalid). Maximum extension is four (4) weeks at HKD 2,000 per week (part-week counted as a full week), payable before move-in. If the assigned room is unavailable due to the prior occupant, Party A shall arrange a comparable nearby room.',
        },
        {
          no: '4.4',
          zh: '押金不得用作抵扣許用費用。許用期內如因乙方使用不當引致房屋、裝修或設施損壞，乙方須立即通知甲方並承擔全部修復及賠償費用，甲方可從押金扣除，不足部分乙方須於接獲通知後七（7）日內補足。',
          en: 'The Deposit shall not be used to offset Licence Fees. Party B shall promptly report and bear full repair/compensation costs for any damage caused by improper use; Party A may deduct such costs from the Deposit and Party B shall settle any shortfall within seven (7) days of notice.',
        },
        {
          no: '4.5',
          zh: '【押金退還及匯款費用】本協議期滿且乙方辦妥退宿交接、經甲方工作人員驗收房間及設施完好，並待許用期內所有水、電、煤氣及雜費帳單出齊並結清後（扣除一切欠款、損壞賠償、遺失門卡／鎖匙費及額外清潔費），甲方將於十四（14）個工作日內（且最遲不晚於許用期滿後六十（60）日內）無息退還押金餘額至乙方提供之香港銀行帳戶。若乙方僅提供內地或其他非香港銀行帳戶，一切跨境匯款手續費、匯率差額及行政費概由乙方承擔。',
          en: "[Refund of Deposit & Remittance Charges] Upon expiry of this Agreement, completion of check-out handover and satisfactory inspection by Party A's staff, and full issuance and settlement of all utility and miscellaneous bills for the Licence Period (after deducting arrears, damage compensation, lost card/key fees, and extra cleaning fees), Party A shall refund the Deposit balance without interest to Party B's Hong Kong bank account within fourteen (14) working days (and no later than 60 days after expiry). Where only a Mainland or non-HK bank account is provided, all remittance charges, exchange rate differences, and admin fees shall be borne by Party B.",
        },
        {
          no: '4.6',
          zh: '本協議簽署後，於整個許用期內，本協議約定之許用費用維持不變，不受市場價格或平台促銷波動影響。',
          en: 'Once executed, the Licence Fee stated herein shall remain fixed throughout the Licence Period regardless of market fluctuations or promotional adjustments.',
        },
      ],
    },
    {
      titleZh: '第五條 官方收款帳戶與逾期付款違約處理',
      titleEn: '5. OFFICIAL PAYMENT ACCOUNT & LATE PAYMENT DEFAULT',
      items: [
        {
          no: '5.1',
          zh: '【嚴格公司收款規定】乙方必須且僅能將本協議項下之押金、許用費用及各項雜費轉帳至下列甲方指定之官方公司銀行帳戶或轉數快（FPS），方視為有效繳款。任何轉帳至員工個人帳戶或未經書面授權之第三方帳戶之款項，甲方概不承認。',
          en: "[Strict Official Payment Rule] All deposits, Licence Fees, and charges must be paid strictly into Party A's designated official corporate bank account or FPS listed below to be valid. Transfers to any staff member's personal account or unauthorised third-party account shall NOT be recognised by Party A.",
          renderOfficialBankTableAfter: true,
        },
        {
          no: '5.2',
          zh: '【逾期付款、滯納行政費及違約利息】乙方須按到期日或之前全數清繳本協議項下所有應付款項。若逾期超過三（3）日仍未繳清，甲方有權：(a) 就每次逾期收取港幣 HKD 300 之逾期行政手續費；及 (b) 就所有逾期未付金額，由原定到期日起計至實際全數清繳日止，按每日 0.1%（或香港上海滙豐銀行最優惠利率加年息 5%）收取逾期利息。若逾期超過十四（14）日仍未繳清，即構成嚴重違約，甲方有權即時以書面（含官方電郵／微信）終止本協議、沒收全部押金並收回許用房間，同時保留向乙方追討一切欠款、利息、清場費及法律費用之權利。',
          en: '[Late Payment, Admin Fee & Default Interest] Party B shall settle all sums due on or before the due date. If any payment is overdue for more than three (3) days, Party A shall be entitled to charge: (a) a one-off late administrative fee of HKD 300 per occurrence; and (b) default interest on all overdue sums at 0.1% per day (or 5% p.a. above the HSBC Prime Rate) from the due date until full payment. Failure to pay for more than fourteen (14) days constitutes a material breach, entitling Party A to terminate this Agreement immediately by written notice (including email/WeChat), forfeit the entire Deposit, re-enter the room, and recover all arrears, interest, clearance costs, and legal expenses.',
        },
      ],
    },
    {
      titleZh: '第六條 甲方權利義務、解約條件、調房安排及責任上限',
      titleEn: "6. PARTY A'S RIGHTS, TERMINATION, RELOCATION & LIABILITY CAP",
      items: [
        {
          no: '6.1',
          zh: '如乙方出現下列任一嚴重違約情形，甲方有權即時書面終止本協議、沒收全部押金並收回許用房間，乙方須於終止通知發出後五（5）日內補齊所有未繳清之費用及賠償：(a) 逾期繳付費用超過十四（14）日；(b) 擅自改變房間用途或破壞房屋結構；(c) 從事非法活動、吸毒、高空擲物或引發重大安全／治安事故；(d) 嚴重違反大廈公契或附件一《管理規定》，經兩次或以上投訴查實且勸諭無效；(e) 未獲甲方事前書面同意，擅自轉租、轉讓、或容留非登記人士過夜／共用房間。',
          en: "Party A may immediately terminate this Agreement by written notice, forfeit the Deposit, and re-enter the room (with Party B settling all outstanding dues within 5 days) if Party B: (a) defaults on payment for >14 days; (b) alters permitted use or damages structure; (c) engages in unlawful acts, throwing objects from height, or serious safety incidents; (d) seriously breaches the DMC or Annex 1 House Rules after 2+ substantiated complaints and warnings; or (e) assigns, sublets, or permits unregistered persons to stay overnight/share the room without Party A's prior written consent.",
        },
        {
          no: '6.2',
          zh: '【經同意轉讓之條件】任何未經甲方事前書面同意之轉租或轉讓均屬無效。如乙方確有需要申請轉讓使用權，須經甲方書面審批同意、由乙方及受讓人簽署甲方規定之正式《提前退租及轉讓協議》、支付轉讓行政費港幣 HKD 1,000及小額違約費，並待受讓人全額繳清押金及費用後方可生效，具體以甲方解釋爲準。',
          en: "[Permitted Transfer] Any subletting or transfer without Party A's prior written consent is void. Any approved transfer requires Party A's written approval, signing Party A's official Early Termination & Assignment Agreement, paying a HKD 1,000 transfer administrative fee and a small default fee, and full settlement of deposit and fees by the incoming resident before taking effect, subject to Party A's interpretation.",
        },
        {
          no: '6.3',
          zh: '【不可抗力調房權】如許用期內因業主收回、政府徵用、大廈維修、火災或其他不可預見之不可抗力原因導致公寓無法繼續居住，甲方有權經書面通知（微信或電郵即為充分）安排乙方遷往同區或相近條件之替代公寓房間。乙方不得據此要求金錢賠償、單方面解約或要求退還已繳款項。',
          en: '[Relocation upon Force Majeure] If the Apartment becomes uninhabitable due to landlord repossession, government requisition, major building works, fire, or other unforeseen force majeure, Party A may upon notice (WeChat or email being sufficient) relocate Party B to a comparable room. Party B shall not claim monetary compensation, terminate this Agreement, or demand a refund on such basis.',
        },
        {
          no: '6.4',
          zh: '【免責及賠償上限】乙方須自行妥善保管個人財物並購買適當保險；甲方對乙方個人財物遺失損壞及個人人身意外概不負責。在適用法律允許之最大範圍內，甲方對任何間接、附帶或懲罰性損失概不承擔責任；即使因甲方重大過失引致乙方直接損失，甲方之累計賠償上限以乙方最近一點五（1.5）個月已繳之許用費用為限。',
          en: "[Disclaimer & Liability Cap] Party B is solely responsible for personal belongings and personal insurance; Party A bears no liability for personal property loss or personal injury. To the fullest extent permitted by law, Party A is not liable for indirect, incidental, or punitive damages, and Party A's aggregate liability for direct loss due to gross negligence shall not exceed 1.5 months of Licence Fees most recently paid by Party B.",
        },
      ],
    },
    {
      titleZh: '第七條 乙方義務、安全責任及甲方進入權',
      titleEn: "7. PARTY B'S OBLIGATIONS, SAFETY & RIGHT OF ENTRY",
      items: [
        {
          no: '7.1',
          zh: '乙方須實名登記入住（配合 KYC 身份核驗），僅可將許用房間作正當住宅用途；不得存放易燃、爆炸、有毒有害或違禁物品；不得私接電線或使用超負荷大功率電器引發火災；並須嚴格遵守附件一《公寓管理規定》。許用期間因乙方自身行為引致之一切人身安全、財務糾紛、高空擲物、火災或違法後果，概由乙方獨自承擔法律及賠償責任。',
          en: 'Party B must complete real-name KYC registration, use the room strictly for lawful residential purposes, store no hazardous/illegal materials, avoid unsafe electrical connections, and comply with Annex 1 House Rules. Party B bears sole legal and financial responsibility for any safety, fire, personal dispute, throwing objects from height, or unlawful incident caused by Party B.',
        },
        {
          no: '7.2',
          zh: '甲方有權安排授權清潔、維修、檢查或管理人員進入公寓公共區域及許用房間履行管理職務及履行看房事務，乙方須積極配合不得阻撓。如遇漏水、火災、設備故障、配合管理處和政府要求或人道救援等緊急情況，甲方有權毋須事先通知立刻直接進入處理；必要時可暫停受影響公共設施作緊急維修而毋須補償。',
          en: 'Party A may arrange for authorised cleaning, maintenance, inspection or management personnel to enter the common areas and the Licensed Room to perform management duties and conduct property viewings, and Party B shall actively cooperate without obstruction. In emergencies such as water leakage, fire, equipment failure, compliance with building management or government requirements, or humanitarian rescue, Party A may enter immediately without prior notice to deal with the situation; where necessary, Party A may temporarily suspend affected common facilities for emergency repair without compensation.',
        },
      ],
    },
    {
      titleZh: '第八條 逾期遷出及遺留物品處理',
      titleEn: '8. HOLDOVER & ABANDONED PROPERTY',
      items: [
        {
          no: '8.1',
          zh: '本協議期滿或因任何原因終止時，乙方須於指定時間前清空個人物品並交還房間及全部門卡鎖匙。如逾期未遷出，乙方須按每日港幣 HKD 500（或原日均許用費用之兩倍，以較高者為準）向甲方支付逾期佔用費。逾期超過三（3）日仍遺留於房間或公寓內之任何物品，均視為乙方自願放棄，甲方有權自行清理處置而毋須承擔任何責任，相關清場及清潔費用由押金扣除。',
          en: 'Upon expiry or termination, Party B shall vacate, remove all belongings, and return all keys/cards by the stipulated deadline. Late vacation incurs a holdover charge of HKD 500 per day (or double the daily Licence Fee, whichever is higher). Any items left behind for more than three (3) days shall be deemed abandoned; Party A may dispose of them without liability and deduct clearance/cleaning costs from the Deposit.',
        },
      ],
    },
    {
      titleZh: '第九條 合約行政及印花稅處理',
      titleEn: '9. CONTRACT ADMINISTRATION & STAMP DUTY',
      items: [
        {
          no: '9.1',
          zh: `如本協議依法或應雙方要求須向香港稅務局繳納印花稅（打釐印），有關實際印花稅款由雙方各承擔一半；如委託甲方代辦合約存檔、身份核驗及相關行政手續，乙方須按實際收費標準繳付合約行政處理費港幣 HKD ${feeStr}（如適用）。`,
          en: `Where stamp duty is payable to the Hong Kong Inland Revenue Department, actual stamp duty shall be borne equally by both parties. Where Party A is engaged to handle contract filing, identity verification and related administrative procedures, Party B shall pay a contract administration fee of HKD ${feeStr} in accordance with the applicable fee schedule (if applicable).`,
        },
      ],
    },
    {
      titleZh: '第十條 電子送達、保密、適用法律及雙語效力',
      titleEn: '10. NOTICES, CONFIDENTIALITY, GOVERNING LAW & LANGUAGE',
      items: [
        {
          no: '10.1',
          zh: '【通知及電子送達】乙方不可撤銷地同意，甲方可透過以下任一方式送達通知或法律文件：(a) 發送至乙方於本協議首頁登記之電郵、微信或 WhatsApp（發送當日即視為合法送達）；(b) 留置於許用房間內（留置當日視為送達）；或 (c) 郵寄至登記地址（寄出後第五日視為送達）。',
          en: '[Notices & Electronic Service] Party B irrevocably consents to service of notices or legal documents by: (a) email, WeChat, or WhatsApp registered on Page 1 (deemed served on dispatch); (b) leaving at the Licensed Room (deemed served same day); or (c) post to the registered address (deemed served on the 5th day after posting).',
        },
        {
          no: '10.2',
          zh: '【保密與完整協議】雙方須對本協議條款及對方機密資料嚴格保密，未經書面同意不得向第三方披露（依法向法院、執法機關或政府部門披露者除外）。本協議連同附件一構成雙方完整協議，取代先前一切口頭或書面陳述；任何修訂須以書面簽署或官方電子確認方為有效。如個別條款被法院裁定無效，不影響其餘條款之效力。',
          en: '[Confidentiality & Entire Agreement] Both parties shall keep this Agreement and confidential information strictly confidential except as required by law, courts, or authorities. This Agreement together with Annex 1 constitutes the entire agreement and supersedes all prior communications. Amendments require written confirmation. Invalidity of any provision shall not affect the remaining provisions.',
        },
        {
          no: '10.3',
          zh: '【不可抗力】因天災、火災、疫情管制、政府行為或其他超出合理控制範圍之不可抗力導致延遲或無法履約，受影響方毋須承擔違約責任，惟須迅速通知對方並採取合理措施減少損失。',
          en: '[Force Majeure] Neither party is liable for delay or non-performance caused by acts of nature, fire, epidemic controls, government actions, or other events beyond reasonable control, provided prompt notice is given and reasonable mitigation steps are taken.',
        },
        {
          no: '10.4',
          zh: '【適用法律、管轄及雙語效力】本協議受香港特別行政區法律管轄並按其詮釋；任何爭議應先友好協商，協商不成時雙方不可撤銷地服從香港法院之專屬司法管轄權。本協議以中文及英文訂立，兩種文本具同等法律效力；倘若中英文版本有任何歧義或不一致之處，概以中文版本為準。',
          en: '[Governing Law, Jurisdiction & Language] This Agreement is governed by and construed under the laws of the Hong Kong Special Administrative Region, and both parties submit to the exclusive jurisdiction of the Hong Kong courts. This Agreement is executed in Chinese and English with equal legal effect; in the event of any discrepancy or inconsistency, the Chinese version shall prevail.',
        },
      ],
    },
  ];
}

// ============================================================================
// 5. 附件一：公寓管理規定 (ANNEX 1: APARTMENT HOUSE RULES，共 4 大項 16 條)
// ============================================================================
export const ANNEX_1_INTRO = {
  zh: '甲方致力為全體住戶營造安全、整潔、和諧之居住環境。如室友間發生生活爭議需甲方調解，將以本規定為準則；嚴重或屢次違反本規定者，甲方有權依主協議第 6.1 條處理。',
  en: '(These House Rules govern shared living standards; repeated or serious breaches may lead to termination under Clause 6.1.)',
};

export const ANNEX_1_SECTIONS: AnnexSectionItem[] = [
  {
    categoryTitle: '一、清潔與廚房規範 Cleaning & Kitchen',
    rules: [
      '1. 個人房間須自行清潔；甲方清潔服務僅限公共區域（獨衛房間另按季度安排基礎清潔），額外清潔需另行付費。',
      '2. 公共區域清潔人員每週上門一次（每月不少於 4 次）；每次煮食或使用廚房後必須即時清潔還原，以免滋生蟲害。',
      '3. 嚴禁於房間內生火煮食；廚房用具使用後須即時清洗並歸回原位。',
      '4. 香港氣候潮濕，每次煮食後須立即將廚餘裝袋綁緊丟至樓層垃圾房；因未清理引致蟑螂或廚房管道堵塞屬人為責任。',
    ],
  },
  {
    categoryTitle: '二、家電與水電安全 Appliances & Energy Safety',
    rules: [
      '5. 冰箱內過期食物須及時自行清理；未經室友同意，不得取用他人存放於冰箱或公共區域之食物及用品。',
      '6. 空調不建議連續運行超過 15 小時，每次應適度休息；出門前必須關閉空調、燈具及一切非必要電源，否則須承擔額外電費。',
      '7. 洗衣機每次使用後建議間隔半小時，切勿一次塞入過多衣物；清洗衣物前須檢查口袋清除硬物雜物，以免損壞機件。',
      '8. 單位內一切傢俱電器均屬甲方所有，凡人為故意損壞或疏忽造成牆體、地板、地磚、傢俱刮痕、裂開或污漬，須及時告知並承擔賠償。',
    ],
  },
  {
    categoryTitle: '三、洗手間與公共空間 Bathroom & Common Areas',
    rules: [
      '9. 建議每次使用共用洗手間不超過 1 小時，室友間友好協調洗漱時間；蓋上馬桶蓋後沖水，如有污漬須即時刷乾淨。',
      '10. 洗澡後須立即清理去水口頭髮，避免淤塞；因頭髮或異物引致淤堵屬人為因素，相關疏通費由責任住戶承擔。',
      '11. 公共區域不得堆積私人物品影響室友通行及生活；雜物區僅限放置行李箱，個人護理用品使用後須放回自己房間。',
    ],
  },
  {
    categoryTitle: '四、日常秩序、安全與合規 Conduct, Safety & Compliance',
    rules: [
      '12. 未經甲方書面同意及全體室友同意，嚴禁帶非登記人士（包括異性訪客）入屋過夜；嚴禁私下移動他人私人物品或擅闖他人房間。',
      '13. 晚上 11:00 後請保持安靜，不得喧嘩或製造噪音影響他人作息。',
      '14. 公寓範圍內嚴禁吸煙、嚴禁飼養寵物、嚴禁高空擲物（違例者將即時報警處理）。',
      '15. 如離港或離開公寓連續超過一（1）個月，須提前通知甲方以便照看單位安全。',
      '16. 嚴禁私自將房間轉租或轉讓予第三方；未經甲方書面同意之轉讓一概無效，甲方有權要求未經授權之第三方即時離開。',
    ],
  },
];

/** 建構簽署當下凍結存檔之完整條款快照 */
export function buildClauseSnapshot(adminFeeHkd = 250): ClauseSnapshot {
  return {
    templateVersion: '2026-v1',
    sections: getBilingualContractSections(adminFeeHkd),
    officialBankDetails: OFFICIAL_BANK_DETAILS,
    annexIntro: ANNEX_1_INTRO,
    annexSections: ANNEX_1_SECTIONS,
  };
}
