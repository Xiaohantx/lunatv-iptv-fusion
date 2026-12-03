import { NextRequest, NextResponse } from 'next/server';

import { getAuthInfoFromCookie } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getIptvPassPrefix(): string {
  const raw = (process.env.IPTV_PASS || process.env.mpass || '')
    .trim()
    .replace(/^\/+|\/+$/g, '');
  return raw ? `/${raw}` : '';
}

export async function GET(request: NextRequest) {
  const storageType = process.env.NEXT_PUBLIC_STORAGE_TYPE || 'localstorage';
  const authInfo = getAuthInfoFromCookie(request);
  if (
    !authInfo ||
    (storageType === 'localstorage'
      ? authInfo.password !== process.env.PASSWORD
      : !authInfo.username || !authInfo.signature)
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const internalUrl = (
    process.env.IPTV_INTERNAL_URL || 'http://127.0.0.1:1905'
  ).trim();
  const passPrefix = getIptvPassPrefix();
  const hasPass = Boolean(passPrefix);
  const publicAdminAllowed = process.env.ALLOW_PUBLIC_IPTV_ADMIN === '1';

  let playlistUrl: URL;
  try {
    const base = new URL(internalUrl);
    if (base.protocol !== 'http:') {
      return NextResponse.json(
        { error: 'iPTV 内部地址配置无效' },
        { status: 503 }
      );
    }
    playlistUrl = new URL(`${passPrefix}/interface.m3u`, base);
  } catch {
    return NextResponse.json(
      { error: 'iPTV 内部地址配置无效' },
      { status: 503 }
    );
  }

  try {
    const res = await fetch(playlistUrl, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return NextResponse.json(
        {
          online: false,
          channelCount: 0,
          hasPass,
          m3uPath: hasPass ? '/<IPTV_PASS>/interface.m3u' : '/interface.m3u',
          epgPath: hasPass ? '/<IPTV_PASS>/playback.xml' : '/playback.xml',
          adminPath: hasPass
            ? '/<IPTV_PASS>/admin'
            : publicAdminAllowed
              ? '/admin'
              : null,
          message: `IPTV 正在初始化或返回 HTTP ${res.status}`,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const text = await res.text();
    const channelCount = (text.match(/^#EXTINF:/gm) || []).length;

    return NextResponse.json(
      {
        online: true,
        channelCount,
        hasPass,
        m3uPath: hasPass ? '/<IPTV_PASS>/interface.m3u' : '/interface.m3u',
        epgPath: hasPass ? '/<IPTV_PASS>/playback.xml' : '/playback.xml',
        adminPath: hasPass
          ? '/<IPTV_PASS>/admin'
          : publicAdminAllowed
            ? '/admin'
            : null,
        message:
          channelCount > 0
            ? `内置 IPTV 运行中 · 已就绪 ${channelCount} 个频道`
            : '内置 IPTV 已启动，频道清单生成中…',
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      {
        online: false,
        channelCount: 0,
        hasPass,
        m3uPath: hasPass ? '/<IPTV_PASS>/interface.m3u' : '/interface.m3u',
        epgPath: hasPass ? '/<IPTV_PASS>/playback.xml' : '/playback.xml',
        adminPath: hasPass
          ? '/<IPTV_PASS>/admin'
          : publicAdminAllowed
            ? '/admin'
            : null,
        message: '内置 IPTV 服务暂未就绪，请稍后刷新',
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
