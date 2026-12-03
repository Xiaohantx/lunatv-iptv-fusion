import fs from 'node:fs';
import path from 'node:path';

import { AdminConfig } from './admin.types';

interface DefaultVodSourceItem {
  name?: string;
  url?: string;
  detail?: string;
  isAdult?: boolean;
}

function getIptvPassPrefix(): string {
  const raw = (process.env.IPTV_PASS || process.env.mpass || '')
    .trim()
    .replace(/^\/+|\/+$/g, '');
  return raw ? `/${raw}` : '';
}

function loadDefaultVodSources(): DefaultVodSourceItem[] {
  const envRaw = process.env.DEFAULT_SOURCES?.trim();
  if (envRaw) {
    try {
      const parsed = JSON.parse(envRaw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      /* ignore invalid DEFAULT_SOURCES env */
    }
  }

  const candidates = [
    path.join(process.cwd(), 'fusion', 'default-sources.json'),
    '/app/fusion/default-sources.json',
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      /* ignore unreadable fallback file */
    }
  }
  return [];
}

/**
 * Apply single-container fusion defaults to an initial LunaTV AdminConfig:
 * 1. Enable Web Live (/live) by default unless ENABLE_WEB_LIVE=false.
 * 2. Register built-in akiralereal/iptv subscription when LiveConfig is empty.
 * 3. Pre-seed VOD sources from DEFAULT_SOURCES / fusion/default-sources.json when SourceConfig is empty.
 */
export function applyFusionDefaults(adminConfig: AdminConfig): void {
  if (process.env.ENABLE_WEB_LIVE !== 'false') {
    adminConfig.SiteConfig.EnableWebLive = true;
  }

  if (
    process.env.DISABLE_BUILTIN_IPTV !== '1' &&
    (!adminConfig.LiveConfig || adminConfig.LiveConfig.length === 0)
  ) {
    const iptvPort = (process.env.IPTV_PORT || '1905').trim();
    const passPrefix = getIptvPassPrefix();
    adminConfig.LiveConfig = [
      {
        key: 'iptv_builtin',
        name: 'akiralereal IPTV 全量聚合',
        url: `http://127.0.0.1:${iptvPort}${passPrefix}/interface.m3u`,
        epg: `http://127.0.0.1:${iptvPort}${passPrefix}/playback.xml`,
        channelNumber: 0,
        from: 'custom',
        disabled: false,
      },
    ];
  }

  if (!adminConfig.SourceConfig || adminConfig.SourceConfig.length === 0) {
    const vodItems = loadDefaultVodSources();
    adminConfig.SourceConfig = vodItems
      .filter(
        (item): item is { name: string; url: string; detail?: string; isAdult?: boolean } =>
          typeof item?.name === 'string' &&
          item.name.trim().length > 0 &&
          typeof item?.url === 'string' &&
          /^https?:\/\//.test(item.url.trim())
      )
      .map((item, idx) => ({
        key: `vod_${idx}`,
        name: item.name.trim(),
        api: item.url.trim(),
        detail:
          typeof item.detail === 'string' && item.detail.trim()
            ? item.detail.trim()
            : undefined,
        from: 'custom' as const,
        disabled: Boolean(item.isAdult),
      }));
  }
}
