// [官網 primeliving-web] app/api/tenant-auth/route.ts
import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

// 整數「分 (Cents)」正規化工具，避免回傳前端的金額帶有浮點數尾差
const toCents = (val: unknown): number => {
  if (val === null || val === undefined || val === '') return 0;
  const num = typeof val === 'number' ? val : Number(String(val).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(num) ? Math.round(num * 100) : 0;
};
const fromCents = (cents: number): number => Number((cents / 100).toFixed(2));

// 輕量級 Serverless 記憶體防暴力破解 (同一 IP 每分鐘最多 12 次嘗試)
const attemptTracker = new Map<string, { count: number; resetAt: number }>();
function isRateLimited(ip: string): boolean {
  const now = Date.now();
  // 順手清理過期紀錄避免記憶體累積
  if (attemptTracker.size > 500) {
    for (const [k, v] of attemptTracker.entries()) {
      if (now > v.resetAt) attemptTracker.delete(k);
    }
  }
  const entry = attemptTracker.get(ip);
  if (!entry || now > entry.resetAt) {
    attemptTracker.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 12;
}

export async function POST(request: Request) {
  try {
    const forwardedFor = request.headers.get('x-forwarded-for') || '';
    const clientIp = forwardedFor.split(',')[0]?.trim() || 'unknown';
    if (isRateLimited(clientIp)) {
      return NextResponse.json(
        { error: '登入嘗試過於頻繁，請稍候 1 分鐘再試。' },
        { status: 429 }
      );
    }

    const { accessCode } = await request.json();
    const cleanInput = String(accessCode || '').replace(/\s+/g, '').toLowerCase();

    // 最短需包含姓名/識別碼 + 4 碼驗證後綴，防止極短字串碰撞
    if (!cleanInput || cleanInput.length < 5) {
      return NextResponse.json(
        { error: '請輸入完整登入碼（姓名 ＋ 電話或證件最後 4 碼）' },
        { status: 400 }
      );
    }

    const snap = await adminDb.collection('tenants').get();

    const matchedTenant = snap.docs.find((docSnap) => {
      const data = docSnap.data();
      // 已退租歸檔帳號如有需要仍可查歷史帳單，若要禁止已退租登入可在此過濾 data.status === 'Terminated'

      const name = String(data.name || '').replace(/\s+/g, '').toLowerCase();
      const engName = String(data.englishName || '').replace(/\s+/g, '').toLowerCase();
      const nameLast4 = name.length >= 2 ? name.slice(-4) : '';

      // 支援新版入位寫入的 identityNumber / idCard / idNumber / passport，且強制有效英數長度 >= 4 才擷取末4碼
      const fullId = String(
        data.identityNumber || data.idCard || data.idNumber || data.passport || ''
      )
        .replace(/[^a-zA-Z0-9]/g, '')
        .toLowerCase();
      const idLast4 = fullId.length >= 4 ? fullId.slice(-4) : '';

      const phone = String(data.phone || '').replace(/\D/g, '');
      const phone8 = phone.length >= 8 ? phone.slice(-8) : '';
      const phone4 = phone.length >= 4 ? phone.slice(-4) : '';

      const contractId = String(data.contractId || '').replace(/\s+/g, '').toLowerCase();
      const latestRefNo = String(data.latestContractRefNo || '').replace(/\s+/g, '').toLowerCase();

      const validCodes: string[] = [];
      if (name && idLast4.length === 4) validCodes.push(name + idLast4);
      if (engName && idLast4.length === 4) validCodes.push(engName + idLast4);
      if (nameLast4 && idLast4.length === 4) validCodes.push(nameLast4 + idLast4);
      if (phone8.length === 8 && idLast4.length === 4) validCodes.push(phone8 + idLast4);
      if (name && phone4.length === 4) validCodes.push(name + phone4);
      if (engName && phone4.length === 4) validCodes.push(engName + phone4);
      if (contractId.length >= 6) validCodes.push(contractId);
      if (latestRefNo.length >= 8) validCodes.push(latestRefNo);

      return validCodes.includes(cleanInput);
    });

    if (!matchedTenant) {
      return NextResponse.json(
        { error: '登入碼無效，請確認您的「姓名 ＋ 電話或證件後 4 碼」是否正確。' },
        { status: 401 }
      );
    }

    const data = matchedTenant.data();
    const amountDueCents = toCents(data.amountDue);

    // 資料脫敏回傳（不暴露完整證件號，同時補齊 contractId 與 latestContractId 供 Dashboard 連動 2026 雙語合約）
    const safePayload = {
      id: matchedTenant.id,
      name: data.name || '',
      propertyAddress: data.propertyAddress || data.propertyName || '',
      roomName: data.roomName || '',
      phone: data.phone || '',
      contractId: data.contractId || '',
      latestContractId: data.latestContractId || '',
      latestContractRefNo: data.latestContractRefNo || '',
      leaseStart: data.leaseStart || '',
      leaseEnd: data.leaseEnd || '',
      monthlyRent: fromCents(toCents(data.monthlyRent)),
      deposit: fromCents(toCents(data.deposit)),
      amountDue: fromCents(amountDueCents),
      hasUnpaidBills: amountDueCents > 0 || Boolean(data.hasUnpaidBills),
      status: data.status || 'Pending',
    };

    return NextResponse.json(safePayload, { status: 200 });
  } catch (error: any) {
    console.error('Auth API Error:', error);
    return NextResponse.json({ error: '系統連線發生錯誤，請稍後再試。' }, { status: 500 });
  }
}
