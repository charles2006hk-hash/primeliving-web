// [官網 primeliving-web] app/api/contracts/tenant-view/route.ts
import { NextResponse } from 'next/server';
import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

export const dynamic = 'force-dynamic';

/**
 * 獨立安全初始化 Firebase Admin Firestore（單例防重載，免依賴 @/lib/firebaseAdmin 檔名差異）
 * 相容整包 JSON 字串或拆分的 PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY 環境變數
 */
function getAdminDb() {
  if (!getApps().length) {
    const rawJson =
      process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
      process.env.FIREBASE_ADMIN_CREDENTIALS ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;

    if (rawJson) {
      const parsed = JSON.parse(rawJson);
      if (typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      initializeApp({ credential: cert(parsed) });
    } else {
      const projectId =
        process.env.FIREBASE_PROJECT_ID ||
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
      const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
      const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

      if (!projectId || !clientEmail || !privateKey) {
        throw new Error(
          '伺服器缺少 Firebase Admin 環境變數 (FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY)'
        );
      }

      initializeApp({
        credential: cert({ projectId, clientEmail, privateKey }),
      });
    }
  }
  return getFirestore();
}

function norm(val: unknown): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-()]/g, '');
}

export async function POST(request: Request) {
  try {
    const adminDb = getAdminDb();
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

    // 嚴格剔除私密 Token，僅於未簽續約時回傳跳往大系統簽署中心之安全連結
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
