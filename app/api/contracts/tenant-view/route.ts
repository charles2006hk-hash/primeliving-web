// [官網 primeliving-web] app/api/contracts/tenant-view/route.ts
import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

function norm(val: unknown): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-()]/g, '');
}

/**
 * POST：供官網 /tenant-portal/dashboard 已登入租客同源安全讀取名下 2026 雙語電子許用協議
 * 核驗邏輯與 /api/tenant-auth 完全對齊，並剔除私密 editToken 與明文 signToken
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const tenantId = String(body?.tenantId || '').trim();
    const verifier = norm(body?.verifier);

    if (!tenantId || !verifier || verifier.length < 4) {
      return NextResponse.json(
        { success: false, error: '缺少租客識別資訊或核驗憑證' },
        { status: 400 }
      );
    }

    const tenantSnap = await adminDb.collection('tenants').doc(tenantId).get();
    if (!tenantSnap.exists) {
      return NextResponse.json({ success: false, error: '找不到租客檔案' }, { status: 404 });
    }

    const tData = tenantSnap.data() || {};

    // 建立與 tenant-auth 完全一致的合法核驗池（包含電話末4碼、證件末4碼、contractId 及新合約編號）
    const fullId = String(
      tData.identityNumber || tData.idCard || tData.idNumber || tData.passport || ''
    )
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase();
    const idLast4 = fullId.length >= 4 ? fullId.slice(-4) : '';

    const phoneDigits = String(tData.phone || '').replace(/\D/g, '');
    const phoneLast4 = phoneDigits.length >= 4 ? phoneDigits.slice(-4) : '';

    const candidates = [
      idLast4,
      phoneLast4,
      fullId,
      phoneDigits,
      norm(tData.contractId),
      norm(tData.latestContractRefNo),
      norm(tData.email),
      norm(tData.accessCode),
    ].filter((x) => x.length >= 4);

    const isVerified = candidates.some(
      (c) => c === verifier || c.endsWith(verifier) || verifier.endsWith(c)
    );
    if (!isVerified) {
      return NextResponse.json({ success: false, error: '租客身分憑證核驗不符' }, { status: 403 });
    }

    // 優先讀取 latestContractId，若無則依 activatedTenantId / terms.tenantId 查找有效 2026 合約
    let contractSnap: FirebaseFirestore.DocumentSnapshot | null = null;
    const explicitId = String(body?.contractId || tData.latestContractId || '').trim();

    if (explicitId) {
      const snap = await adminDb.collection('contracts').doc(explicitId).get();
      if (snap.exists) contractSnap = snap;
    }

    if (!contractSnap) {
      const q1 = await adminDb
        .collection('contracts')
        .where('activatedTenantId', '==', tenantId)
        .limit(5)
        .get();
      const validDoc = q1.docs.find((d) => d.data()?.status !== 'Voided');
      if (validDoc) {
        contractSnap = validDoc;
      } else {
        const q2 = await adminDb
          .collection('contracts')
          .where('terms.tenantId', '==', tenantId)
          .limit(5)
          .get();
        const validDoc2 = q2.docs.find((d) => d.data()?.status !== 'Voided');
        if (validDoc2) contractSnap = validDoc2;
      }
    }

    if (!contractSnap || !contractSnap.exists) {
      return NextResponse.json({ success: true, contract: null });
    }

    const cData = contractSnap.data() || {};
    if (cData.status === 'Voided') {
      return NextResponse.json({ success: true, contract: null });
    }

    const isSigned = ['Signed_Pending_Approval', 'Signed', 'Activated'].includes(
      String(cData.status || '')
    );

    const { signToken, editToken: _e, ...readonlyContract } = cData;

    const adminBaseUrl = (
      process.env.NEXT_PUBLIC_ADMIN_BASE_URL || 'https://admin.primelivinghk.com'
    ).replace(/\/$/, '');

    return NextResponse.json({
      success: true,
      contract: {
        id: contractSnap.id,
        ...readonlyContract,
        pendingSignPath:
          !isSigned && signToken
            ? `${adminBaseUrl}/sign/${contractSnap.id}?token=${signToken}`
            : null,
      },
    });
  } catch (err) {
    console.error('[POST /api/contracts/tenant-view] 錯誤:', err);
    return NextResponse.json({ success: false, error: '讀取電子合約失敗' }, { status: 500 });
  }
}
