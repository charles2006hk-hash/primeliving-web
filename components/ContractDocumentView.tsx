// components/ContractDocumentView.tsx
'use client';

import React from 'react';
import {
  LicenceContractTerms,
  ContractAuditTrail,
  ClauseSnapshot,
  PARTY_A_INFO,
  OFFICIAL_BANK_DETAILS,
  getBilingualContractSections,
  ANNEX_1_INTRO,
  ANNEX_1_SECTIONS,
  formatHKD,
  formatChineseDateParts,
} from '@/lib/contractTemplate2026';

export interface ContractDocumentViewProps {
  terms: LicenceContractTerms;
  /** 若該合約已完成簽署，優先讀取簽署當下凍結於 Firestore 的條款快照，防止未來改版導致雙邊顯示差異 */
  clauseSnapshot?: Partial<ClauseSnapshot>;
  signatureDataUrl?: string;
  signedLicenseeName?: string;
  signedLicenseeIdNo?: string;
  signedDate?: string;
  audit?: ContractAuditTrail;
  liveLicenseeOverride?: {
    name?: string;
    idNo?: string;
    tel?: string;
    wechat?: string;
    email?: string;
  };
}

export default function ContractDocumentView({
  terms,
  clauseSnapshot,
  signatureDataUrl,
  signedLicenseeName,
  signedLicenseeIdNo,
  signedDate,
  liveLicenseeOverride,
}: ContractDocumentViewProps) {
  // 優先使用簽署當下凍結的條款快照；尚未簽署的草稿才回退至本地程式碼常數
  const sections =
    clauseSnapshot?.sections && clauseSnapshot.sections.length > 0
      ? clauseSnapshot.sections
      : getBilingualContractSections(terms.adminFeeHkd ?? 250);
  const bankDetails =
    clauseSnapshot?.officialBankDetails && clauseSnapshot.officialBankDetails.length > 0
      ? clauseSnapshot.officialBankDetails
      : OFFICIAL_BANK_DETAILS;
  const annexIntro = clauseSnapshot?.annexIntro || ANNEX_1_INTRO;
  const annexSections =
    clauseSnapshot?.annexSections && clauseSnapshot.annexSections.length > 0
      ? clauseSnapshot.annexSections
      : ANNEX_1_SECTIONS;

  const cDate = formatChineseDateParts(terms.contractDate);
  const sDate = formatChineseDateParts(terms.startDate);
  const eDate = formatChineseDateParts(terms.endDate);
  const depDue = formatChineseDateParts(terms.depositDueDate);
  const firstDue = formatChineseDateParts(terms.firstInstallmentDueDate);
  const secondDue = formatChineseDateParts(terms.secondInstallmentDueDate || terms.startDate);
  const partyBSignDate = formatChineseDateParts(signedDate || terms.contractDate);

  const displayName = liveLicenseeOverride?.name ?? terms.licenseeName;
  const displayIdNo = liveLicenseeOverride?.idNo ?? terms.licenseeIdNo;
  const displayTel = liveLicenseeOverride?.tel ?? terms.licenseeTel;
  const displayWeChat = liveLicenseeOverride?.wechat ?? terms.licenseeWeChat;
  const displayEmail = liveLicenseeOverride?.email ?? terms.licenseeEmail;

  return (
    <div className="bg-white text-slate-900 shadow-xl border border-slate-200 rounded-2xl p-5 sm:p-8 md:p-12 max-w-[210mm] mx-auto print:shadow-none print:border-none print:p-0 print:max-w-none font-sans leading-relaxed">
      {/* 雙品牌標頭與標題區 */}
      <div className="border-b-2 border-slate-900 pb-4 mb-5">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="佳寓 Prime Living"
              className="h-9 w-auto object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-blue-900 text-white text-xs font-black tracking-wider">
                HK 港灣之家
              </span>
              <span className="text-slate-400 font-bold">×</span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-xs font-black tracking-wider">
                佳寓 PRIME LIVING
              </span>
            </div>
          </div>
          <div className="text-[11px] font-mono text-slate-500 text-right">
            BR No.: {PARTY_A_INFO.brNo}
          </div>
        </div>

        <h1 className="text-xl sm:text-2xl font-black text-center tracking-tight text-slate-900">
          公寓許用及管理服務協議
        </h1>
        <p className="text-xs sm:text-sm font-bold text-center tracking-widest text-slate-600 uppercase mt-0.5">
          RESIDENTIAL LICENCE &amp; MANAGEMENT SERVICES AGREEMENT
        </p>

        <div className="mt-4 flex flex-col sm:flex-row sm:justify-between gap-1 text-xs font-bold text-slate-700">
          <div>
            合約編號 Ref. No.:{' '}
            <span className="font-mono underline decoration-slate-400 underline-offset-4 px-1">
              {terms.refNo || '________________________'}
            </span>
          </div>
          <div>
            簽訂日期 Date:{' '}
            <span className="font-mono underline decoration-slate-400 underline-offset-4 px-1">
              {cDate.full}
            </span>
          </div>
        </div>
      </div>

      {/* 首頁：協議雙方及核心條款摘要表 */}
      <div className="mb-6 overflow-hidden border border-slate-800 rounded-lg">
        <div className="bg-slate-900 text-white px-3.5 py-2 text-xs font-black tracking-wider">
          協議雙方及核心條款摘要 &nbsp;PARTIES &amp; KEY TERMS SUMMARY
        </div>
        <table className="w-full text-xs border-collapse">
          <tbody className="divide-y divide-slate-300">
            <tr>
              <td className="w-1/3 sm:w-1/4 bg-slate-50 p-2.5 font-bold border-r border-slate-300 align-top">
                甲方（單位管理者）
                <div className="text-[10px] font-semibold text-slate-500">Party A (Manager)</div>
              </td>
              <td className="p-2.5 space-y-0.5">
                <div>
                  公司名稱 Company：<strong className="font-black">{PARTY_A_INFO.companyName}</strong>
                </div>
                <div>
                  商業登記證號碼 BR No.：<strong className="font-mono">{PARTY_A_INFO.brNo}</strong>
                </div>
              </td>
            </tr>

            <tr>
              <td className="bg-slate-50 p-2.5 font-bold border-r border-slate-300 align-top">
                乙方（獲許可人）
                <div className="text-[10px] font-semibold text-slate-500">Party B (Licensee)</div>
              </td>
              <td className="p-2.5 space-y-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  <div>
                    姓名 Name：
                    <strong className="underline underline-offset-4">
                      {displayName || '____________________'}
                    </strong>
                  </div>
                  <div>
                    證件號碼 ID/Passport No.：
                    <strong className="font-mono underline underline-offset-4">
                      {displayIdNo || '____________________'}
                    </strong>
                  </div>
                  <div>
                    電話 Tel：
                    <strong className="font-mono underline underline-offset-4">
                      {displayTel || '____________________'}
                    </strong>
                  </div>
                  <div>
                    微信 WeChat：
                    <strong className="font-mono underline underline-offset-4">
                      {displayWeChat || '____________________'}
                    </strong>
                  </div>
                </div>
                <div>
                  電郵 Email（法定送達用）：
                  <strong className="font-mono underline underline-offset-4 break-all">
                    {displayEmail || '________________________________________'}
                  </strong>
                </div>
              </td>
            </tr>

            <tr>
              <td className="bg-slate-50 p-2.5 font-bold border-r border-slate-300 align-top">
                公寓及許用房間
                <div className="text-[10px] font-semibold text-slate-500">Apartment &amp; Room</div>
              </td>
              <td className="p-2.5">
                香港{' '}
                <strong className="underline underline-offset-4 px-1">
                  {terms.propertyName || '________________'}
                </strong>{' '}
                屋苑/大廈{' '}
                <strong className="underline underline-offset-4 px-1">
                  {terms.buildingBlock || '—'}
                </strong>{' '}
                座{' '}
                <strong className="underline underline-offset-4 px-1">
                  {terms.floor || '—'}
                </strong>{' '}
                樓{' '}
                <strong className="underline underline-offset-4 px-1">
                  {terms.flatUnit || '—'}
                </strong>{' '}
                室{' '}
                <strong className="underline underline-offset-4 px-1 text-blue-800">
                  {terms.roomName || '—'}
                </strong>{' '}
                房
                <span className="text-slate-500 text-[11px] block mt-0.5">
                  （下稱「公寓」；指定房間／床位下稱「許用房間」）
                </span>
              </td>
            </tr>

            <tr>
              <td className="bg-slate-50 p-2.5 font-bold border-r border-slate-300 align-top">
                許用期
                <div className="text-[10px] font-semibold text-slate-500">Licence Period</div>
              </td>
              <td className="p-2.5">
                由 <strong className="font-mono">{sDate.full}</strong>（12:00pm）至{' '}
                <strong className="font-mono">{eDate.full}</strong>（12:00pm）止
                <span className="text-slate-500 text-[11px] block mt-0.5">
                  （固定期內除雙方書面協議外不可提早終止）
                </span>
              </td>
            </tr>

            <tr>
              <td className="bg-slate-50 p-2.5 font-bold border-r border-slate-300 align-top">
                許用費用及雜費
                <div className="text-[10px] font-semibold text-slate-500">Fees &amp; Charges</div>
              </td>
              <td className="p-2.5 space-y-1">
                <div>
                  每月許用費用 Monthly Licence Fee：
                  <strong className="font-mono text-sm">
                    {' '}
                    HKD {formatHKD(terms.monthlyLicenceFee)}{' '}
                  </strong>
                  （不包括水、電、煤氣費）
                </div>
                <div>
                  每月公共清潔費 Cleaning Fee：
                  <strong className="font-mono">
                    HKD {formatHKD(terms.cleaningFeeMonthly ?? 300)}／月
                  </strong>
                  &nbsp;&nbsp;|&nbsp;&nbsp;管理費 Management Fee：
                  <strong className="font-mono">
                    HKD {formatHKD(terms.managementFeeMonthly ?? 0)}／月
                  </strong>
                </div>
                <div>
                  水電煤包乾補貼額 Utilities Allowance：
                  <strong className="font-mono">
                    HKD {formatHKD(terms.utilitiesAllowanceMonthly ?? 300)}／月／床位
                  </strong>
                  （詳見第 4.1 條）
                </div>
              </td>
            </tr>

            <tr>
              <td className="bg-slate-50 p-2.5 font-bold border-r border-slate-300 align-top">
                保證金（押金）
                <div className="text-[10px] font-semibold text-slate-500">Security Deposit</div>
              </td>
              <td className="p-2.5">
                <strong className="font-mono text-sm">HKD {formatHKD(terms.depositAmount)}</strong>
                （相當於兩個月許用費用；須於 <strong className="font-mono">{depDue.full}</strong> 前繳付）
              </td>
            </tr>

            <tr>
              <td className="bg-slate-50 p-2.5 font-bold border-r border-slate-300 align-top">
                分期繳款安排
                <div className="text-[10px] font-semibold text-slate-500">Payment Schedule</div>
              </td>
              <td className="p-2.5 space-y-1">
                <div>
                  首期（三個月費用）：須於 <strong className="font-mono">{firstDue.full}</strong> 前繳付{' '}
                  <strong className="font-mono">HKD {formatHKD(terms.firstInstallmentAmount)}</strong>
                </div>
                <div>
                  第二期（三個月費用）：須於起租日（<strong className="font-mono">{secondDue.full}</strong>）前繳付{' '}
                  <strong className="font-mono">HKD {formatHKD(terms.secondInstallmentAmount)}</strong>
                </div>
                <div>
                  尾期（餘下半年費用）：須於到港後 3 日內或{' '}
                  <strong className="font-mono">{terms.finalInstallmentCutoffYear || sDate.y} 年 8 月 31 日</strong>
                  前（以較早者為準）繳清{' '}
                  <strong className="font-mono">HKD {formatHKD(terms.finalInstallmentAmount)}</strong>
                </div>
                {terms.paymentNotes && (
                  <div className="text-[11px] font-bold text-blue-800 bg-blue-50 px-2 py-1 rounded border border-blue-200 mt-1">
                    補充約定：{terms.paymentNotes}
                  </div>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* 主協議雙語條款（前言 0.1 至 第十條 10.4） */}
      <div className="space-y-5 text-xs">
        {sections.map((sec) => (
          <div key={sec.titleEn} className="space-y-2.5">
            <h2 className="text-xs sm:text-sm font-black bg-slate-100 border-l-4 border-slate-900 px-3 py-1.5 text-slate-900">
              {sec.titleZh} &nbsp;
              <span className="text-slate-500 font-bold">{sec.titleEn}</span>
            </h2>

            {sec.items.map((item) => (
              <div key={item.no} className="space-y-1 pl-1">
                <p className="text-slate-900 font-medium leading-relaxed">
                  <strong className="font-mono mr-1.5">{item.no}</strong>
                  {item.zh}
                </p>
                <p className="text-slate-500 text-[11px] leading-relaxed">
                  <strong className="font-mono mr-1.5">{item.no}</strong>
                  {item.en}
                </p>

                {item.renderOfficialBankTableAfter && (
                  <div className="my-3 border border-slate-700 rounded-lg overflow-hidden">
                    <div className="bg-slate-800 text-white px-3 py-1.5 text-[11px] font-black">
                      甲方指定官方收款帳戶資料 &nbsp;PARTY A DESIGNATED CORPORATE BANK DETAILS
                    </div>
                    <table className="w-full text-[11px] border-collapse">
                      <tbody className="divide-y divide-slate-200">
                        {bankDetails.map((row) => (
                          <tr key={row.labelEn}>
                            <td className="w-1/3 bg-slate-50 p-2 font-bold border-r border-slate-200 align-top">
                              {row.labelZh}
                              <div className="text-[10px] text-slate-500 font-normal">{row.labelEn}</div>
                            </td>
                            <td className="p-2 font-mono font-semibold text-slate-800 whitespace-pre-line">
                              {row.value}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* 簽署確認聲明與雙方簽署欄 */}
      <div className="mt-8 pt-5 border-t-2 border-slate-800 break-inside-avoid">
        <p className="text-xs font-bold text-slate-900">
          雙方確認已詳細閱讀、理解並同意受本協議及附件一所有條款約束，謹此簽署作實（一式兩份，雙方各執一份）：
        </p>
        <p className="text-[11px] text-slate-500 mb-4">
          Both parties confirm they have read, understood, and agreed to be bound by this Agreement and Annex 1 (in duplicate):
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* 甲方簽章欄 */}
          <div className="border border-slate-400 rounded-xl p-4 bg-slate-50/60 flex flex-col justify-between min-h-[210px]">
            <div className="space-y-1 text-xs">
              <div className="font-black text-slate-900">
                甲方（管理公司）Party A — Management Company
              </div>
              <div>
                公司名稱 Company Name：<strong>{PARTY_A_INFO.companyName}</strong>
              </div>
              <div>
                商業登記證號 BR No.：<strong className="font-mono">{PARTY_A_INFO.brNo}</strong>
              </div>
            </div>

            <div className="my-3 flex items-center gap-3">
              <div className="relative inline-flex items-center justify-center w-28 h-28 rounded-full border-[3px] border-blue-800/80 text-blue-900/85 select-none rotate-[-6deg]">
                <div className="w-24 h-24 rounded-full border border-blue-800/60 flex flex-col items-center justify-center text-center px-1">
                  <span className="text-[8px] font-black tracking-tighter leading-tight">
                    PRIME LIVING PROPERTY (HK)
                  </span>
                  <span className="text-[10px] font-black my-0.5 text-blue-950">授權合約專用章</span>
                  <span className="text-[7px] font-bold tracking-tight leading-tight">
                    MANAGEMENT LIMITED
                  </span>
                  <span className="text-[7px] font-mono mt-0.5">BR: 80397524</span>
                </div>
              </div>
              <div className="text-[10px] text-slate-500">
                簽署及公司蓋章
                <br />
                Authorised Signature &amp; Company Chop
              </div>
            </div>

            <div className="text-xs font-bold border-t border-slate-300 pt-2">
              日期 Date：<span className="font-mono">{cDate.full}</span>
            </div>
          </div>

          {/* 乙方電子簽署欄 */}
          <div className="border border-slate-400 rounded-xl p-4 bg-white flex flex-col justify-between min-h-[210px]">
            <div className="space-y-1 text-xs">
              <div className="font-black text-slate-900">
                乙方（獲許可人）Party B — Licensee / Guardian
              </div>
              <div>
                姓名 Name：
                <strong>{signedLicenseeName || displayName || '________________________'}</strong>
              </div>
              <div>
                身份證／護照號碼 ID/Passport No.：
                <strong className="font-mono">
                  {signedLicenseeIdNo || displayIdNo || '__________________'}
                </strong>
              </div>
            </div>

            <div className="my-3">
              {signatureDataUrl ? (
                <div className="border border-emerald-200 bg-emerald-50/30 rounded-lg p-2 flex flex-col items-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={signatureDataUrl}
                    alt="乙方電子簽署"
                    className="max-h-20 object-contain"
                  />
                  <span className="text-[10px] font-bold text-emerald-700 mt-1">
                    ✓ 已完成電子簽署 (香港《電子交易條例》第553章認證)
                  </span>
                </div>
              ) : (
                <div className="h-24 border-2 border-dashed border-slate-300 rounded-lg flex items-center justify-center text-xs text-slate-400 font-bold">
                  待乙方於下方簽署板電子簽名
                </div>
              )}
              <div className="text-[10px] text-slate-500 mt-1">
                獲許可人或其監護人簽署 Signature of Licensee / Guardian
              </div>
            </div>

            <div className="text-xs font-bold border-t border-slate-300 pt-2">
              日期 Date：
              <span className="font-mono">
                {signatureDataUrl ? partyBSignDate.full : '202___ 年 ____ 月 ____ 日'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 附件一：公寓管理規定 (16 條完整規範) */}
      <div className="mt-10 pt-6 border-t-2 border-slate-900">
        <h2 className="text-base sm:text-lg font-black text-center text-slate-900">
          附件一：公寓管理規定
        </h2>
        <p className="text-xs font-bold text-center text-slate-500 uppercase tracking-wider mb-3">
          ANNEX 1: APARTMENT HOUSE RULES
        </p>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-700 mb-4">
          <p className="font-semibold">{annexIntro.zh}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">{annexIntro.en}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {annexSections.map((sec) => (
            <div
              key={sec.categoryTitle}
              className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-1.5 break-inside-avoid"
            >
              <h3 className="font-black text-slate-900 border-b border-slate-100 pb-1">
                {sec.categoryTitle}
              </h3>
              {sec.rules.map((rule) => (
                <p key={rule.slice(0, 6)} className="text-slate-700 leading-relaxed">
                  {rule}
                </p>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* 頁尾：僅保留品牌文字與合約編號 */}
      <div className="mt-8 pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
        <span>{PARTY_A_INFO.brandFooter}</span>
        <span className="font-mono">{terms.refNo}</span>
      </div>
    </div>
  );
}
