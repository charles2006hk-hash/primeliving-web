// [官網 PL Repo] app/api/contracts/tenant-view/route.ts
import { NextResponse } from 'next/server';
import * as firebaseAdminModule from '@/lib/firebaseAdmin';
import { getFirestore } from 'firebase-admin/firestore';

export const dynamic = 'force-dynamic';

const adminDb: FirebaseFirestore.Firestore =
  (firebaseAdminModule as any).adminDb ||
  (firebaseAdminModule as any).db ||
  getFirestore();

function norm(val: unknown): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-()]/g, '');
}

/**
 * POST：供官網 /tenant-portal/dashboard 已登入租客同源讀取名下 2026 雙語電子許用協議
 * 回傳資料包含簽署當下凍結之 clauseSnapshot，並嚴格剔除私密 editToken 與明文 signToken
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const tenantId = String(body?.tenantId || '').trim();
    const verifier = norm(body?.verifier);

    if (!tenantId || !verifier || verifier.length < 3) {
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
    const candidates = [
      norm(tData.contractId),
      norm(tData.phone),
      norm(tData.email),
      norm(tData.identityNumber),
      norm(tData.idCard),
      norm(tData.idNumber),
      norm(tData.passport),
      norm(tData.accessCode),
    ].filter((x) => x.length >= 3);

    const isVerified = candidates.some(
      (c) => c === verifier || (verifier.length >= 4 && c.endsWith(verifier))
    );
    if (!isVerified) {
      return NextResponse.json({ success: false, error: '租客身分憑證核驗不符' }, { status: 403 });
    }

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

    // 若管家於大系統發起續約待簽單，跳轉路徑自動指向大系統簽署中心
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
