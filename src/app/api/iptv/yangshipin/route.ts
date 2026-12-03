import { NextRequest, NextResponse } from 'next/server';

import { getAuthInfoFromCookie } from '@/lib/auth';
import { getConfig } from '@/lib/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_COOKIE_LENGTH = 64 * 1024;
const IMPORT_TIMEOUT_MS = 90_000;

function safeMessage(value: unknown, submittedCookie: string): string {
  const message = typeof value === 'string' ? value : '';
  return message
    .replaceAll(submittedCookie, '[已隐藏]')
    .replace(/(cookie|token|password)\s*[:=][^\r\n]*/gi, '$1=<已隐藏>')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 300);
}

function getIptvPassPrefix(): string {
  const raw = (process.env.IPTV_PASS || process.env.mpass || '')
    .trim()
    .replace(/^\/+|\/+$/g, '');
  return raw ? `/${raw}` : '';
}

export async function POST(req: NextRequest) {
  const storageType = process.env.NEXT_PUBLIC_STORAGE_TYPE || 'localstorage';
  const authInfo = getAuthInfoFromCookie(req);
  if (!authInfo) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (storageType !== 'localstorage') {
    const username = authInfo.username;
    const config = await getConfig();
    if (username !== process.env.USERNAME) {
      const user = config.UserConfig.Users.find((u) => u.username === username);
      if (!user || user.role !== 'admin' || user.banned) {
        return NextResponse.json({ error: '权限不足' }, { status: 401 });
      }
    }
  } else if (authInfo.password !== process.env.PASSWORD) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '请求格式错误' }, { status: 400 });
  }

  const cookie =
    body && typeof body === 'object' && 'cookie' in body
      ? (body as { cookie?: unknown }).cookie
      : undefined;
  if (typeof cookie !== 'string' || !cookie.trim()) {
    return NextResponse.json(
      { error: '请粘贴从 yangshipin.cn 请求头复制的完整 Cookie' },
      { status: 400 }
    );
  }
  const payload = cookie.trim();
  if (payload.length > MAX_COOKIE_LENGTH || /[\0]/.test(payload)) {
    return NextResponse.json(
      { error: 'Cookie 内容过长或格式无效' },
      { status: 413 }
    );
  }

  const internalUrl = (
    process.env.IPTV_INTERNAL_URL || 'http://127.0.0.1:1905'
  ).trim();
  let endpoint: URL;
  try {
    const base = new URL(internalUrl);
    if (
      base.protocol !== 'http:' ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    ) {
      return NextResponse.json(
        { error: 'iPTV 内部地址配置无效' },
        { status: 503 }
      );
    }
    endpoint = new URL(`${getIptvPassPrefix()}/api/extractors`, base);
  } catch {
    return NextResponse.json(
      { error: 'iPTV 内部地址配置无效' },
      { status: 503 }
    );
  }

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'browserLoginImport',
        id: 'yangshipin',
        payload,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(IMPORT_TIMEOUT_MS),
    });

    let result: {
      success?: boolean;
      message?: unknown;
      data?: {
        authenticated?: unknown;
        message?: unknown;
        account?: { nickname?: unknown; vip?: unknown } | null;
      };
    } | null = null;
    try {
      result = await upstream.json();
    } catch {
      result = null;
    }

    if (!upstream.ok || !result?.success) {
      const message =
        safeMessage(result?.message, payload) ||
        'iPTV 未能导入这份 Cookie，请确认复制的是官网请求头中的完整值。';
      return NextResponse.json(
        { success: false, error: message },
        { status: 502, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const account = result.data?.account;
    const nickname =
      typeof account?.nickname === 'string'
        ? account.nickname.slice(0, 120)
        : '';
    const authenticated = result.data?.authenticated === true;
    const message =
      safeMessage(result.data?.message ?? result.message, payload) ||
      (authenticated
        ? '央视频账号已通过 iPTV 校验。'
        : 'Cookie 已提交，但官网暂未识别到登录账号。');

    return NextResponse.json(
      {
        success: true,
        authenticated,
        nickname,
        vip: account?.vip === true,
        message,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: '无法连接内置 iPTV 服务，请稍后重试。' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
