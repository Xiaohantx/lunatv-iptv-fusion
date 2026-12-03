/* eslint-disable @typescript-eslint/no-explicit-any */

import { NextRequest, NextResponse } from 'next/server';

import { getConfig } from '@/lib/config';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const url = searchParams.get('url');
  const source = searchParams.get('moontv-source');

  if (!url) {
    return NextResponse.json({ error: 'Missing url' }, { status: 400 });
  }
  const config = await getConfig();
  const liveSource = config.LiveConfig?.find((s: any) => s.key === source);
  if (!liveSource) {
    return NextResponse.json({ error: 'Source not found' }, { status: 404 });
  }
  const ua = liveSource.ua || 'AptvPlayer/1.4.10';

  try {
    const decodedUrl = url;
    const response = await fetch(decodedUrl, {
      cache: 'no-cache',
      redirect: 'follow',
      credentials: 'same-origin',
      headers: {
        'User-Agent': ua,
      },
    });

    if (!response.ok) {
      return NextResponse.json({ error: 'Failed to fetch', message: response.statusText }, { status: 500 });
    }

    const contentType = response.headers.get('Content-Type');
    const ct = (contentType || '').toLowerCase();
    if (ct.includes('video/mp4')) {
      response.body?.cancel();
      return NextResponse.json({ success: true, type: 'mp4' }, { status: 200 });
    }
    if (ct.includes('video/x-flv')) {
      response.body?.cancel();
      return NextResponse.json({ success: true, type: 'flv' }, { status: 200 });
    }
    if (ct.includes('application/json') || ct.includes('text/html')) {
      const bodyText = (await response.text()).trim();
      return NextResponse.json(
        {
          success: true,
          type: 'unavailable',
          message: bodyText.slice(0, 160) || '上游频道暂不可播放',
        },
        { status: 200 }
      );
    }
    if (ct.includes('text/plain')) {
      const bodyText = (await response.text()).trim();
      if (!bodyText.includes('#EXTM3U')) {
        return NextResponse.json(
          {
            success: true,
            type: 'unavailable',
            message: bodyText.slice(0, 160) || '上游频道未返回有效 M3U8 播放列表',
          },
          { status: 200 }
        );
      }
      return NextResponse.json({ success: true, type: 'm3u8' }, { status: 200 });
    }
    response.body?.cancel();
    return NextResponse.json({ success: true, type: 'm3u8' }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch', message: error }, { status: 500 });
  }
}