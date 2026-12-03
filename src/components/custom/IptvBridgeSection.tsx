'use client';

import { RefreshCw, Tv } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

interface IptvStatusData {
  online: boolean;
  channelCount: number;
  hasPass: boolean;
  m3uPath: string;
  epgPath: string;
  adminPath: string | null;
  message: string;
}

export function IptvBridgeSection({ canManage }: { canManage: boolean }) {
  const [status, setStatus] = useState<IptvStatusData | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  const [cookie, setCookie] = useState('');
  const [showCookie, setShowCookie] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgOk, setMsgOk] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/iptv/status', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as IptvStatusData;
        setStatus(data);
      }
    } catch {
      /* ignore transient fetch error */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const copyPath = async (path: string, key: string) => {
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      await navigator.clipboard.writeText(`${origin}${path}`);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1600);
    } catch {
      /* ignore clipboard error */
    }
  };

  const importCookie = async () => {
    const payload = cookie.trim();
    if (!payload || busy) return;
    setBusy(true);
    setMsg('正在交给内置 IPTV 校验登录态…');
    setMsgOk(false);
    try {
      const res = await fetch('/api/iptv/yangshipin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cookie: payload }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        authenticated?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.success) {
        const errText = data.error || data.message || '导入失败，请稍后重试。';
        setMsg(errText.replaceAll(payload, '[已隐藏]'));
        setMsgOk(false);
      } else {
        setMsg(data.message || '导入完成');
        setMsgOk(Boolean(data.authenticated));
        if (data.authenticated) {
          void loadStatus();
        }
      }
    } catch {
      setMsg('网络异常，无法连接后端服务');
      setMsgOk(false);
    } finally {
      setCookie('');
      setShowCookie(false);
      setBusy(false);
    }
  };

  return (
    <div className='mt-6 pt-5 border-t border-gray-200 dark:border-gray-700 space-y-4'>
      <div className='flex items-center justify-between'>
        <div className='flex items-center gap-2'>
          <Tv className='w-4 h-4 text-blue-500' />
          <h4 className='text-sm font-semibold text-gray-800 dark:text-gray-200'>
            内置 akiralereal/iptv 引擎
          </h4>
        </div>
        <button
          type='button'
          onClick={() => void loadStatus()}
          disabled={loading}
          className='inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors disabled:opacity-50'
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </button>
      </div>

      <div className='rounded-xl bg-gray-100/70 dark:bg-gray-800/60 border border-gray-200/70 dark:border-gray-700/70 p-3 space-y-2'>
        <div className='flex items-center gap-2 text-xs'>
          <span
            className={`inline-block w-2 h-2 rounded-full shrink-0 ${
              status?.online ? 'fusion-status-online bg-green-500' : 'bg-amber-500'
            }`}
          />
          <span className='text-gray-800 dark:text-gray-200 font-medium'>
            {status?.message || (loading ? '正在检测状态…' : '暂未获取到状态')}
          </span>
        </div>

        {status && (
          <div className='space-y-1.5 pt-2 border-t border-gray-200/70 dark:border-gray-700/60 text-xs'>
            <div className='flex items-center justify-between gap-2'>
              <span className='text-gray-500 dark:text-gray-400 truncate'>
                M3U 订阅：<code className='text-gray-800 dark:text-gray-200'>{status.m3uPath}</code>
              </span>
              {!status.hasPass && (
                <button
                  type='button'
                  onClick={() => void copyPath(status.m3uPath, 'm3u')}
                  className='px-2 py-0.5 rounded-md border border-gray-300 dark:border-gray-600 text-[11px] text-gray-700 dark:text-gray-200 hover:bg-gray-200/60 dark:hover:bg-gray-700 shrink-0'
                >
                  {copiedKey === 'm3u' ? '已复制' : '复制'}
                </button>
              )}
            </div>
            <div className='flex items-center justify-between gap-2'>
              <span className='text-gray-500 dark:text-gray-400 truncate'>
                EPG 节目单：<code className='text-gray-800 dark:text-gray-200'>{status.epgPath}</code>
              </span>
              {!status.hasPass && (
                <button
                  type='button'
                  onClick={() => void copyPath(status.epgPath, 'epg')}
                  className='px-2 py-0.5 rounded-md border border-gray-300 dark:border-gray-600 text-[11px] text-gray-700 dark:text-gray-200 hover:bg-gray-200/60 dark:hover:bg-gray-700 shrink-0'
                >
                  {copiedKey === 'epg' ? '已复制' : '复制'}
                </button>
              )}
            </div>
            {status.hasPass && (
              <p className='text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed'>
                已启用 <code className='text-gray-700 dark:text-gray-200'>IPTV_PASS</code> 保护：外部播放器请将
                <code className='text-gray-700 dark:text-gray-200'> &lt;IPTV_PASS&gt; </code>
                替换为部署密码（管理后台：<code>/你的密码/admin</code>）。
              </p>
            )}
          </div>
        )}
      </div>

      {canManage && (
        <div className='space-y-2'>
          <div className='flex items-center justify-between'>
            <h5 className='text-xs font-medium text-gray-700 dark:text-gray-300'>
              央视频 Cookie 导入（会员频道）
            </h5>
          </div>
          <div className='flex gap-2'>
            <input
              type={showCookie ? 'text' : 'password'}
              value={cookie}
              onChange={(e) => setCookie(e.target.value)}
              placeholder='粘贴 yangshipin.cn 请求头完整 Cookie'
              autoComplete='off'
              spellCheck={false}
              disabled={busy}
              className='flex-1 min-w-0 px-3 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-100 rounded-lg focus:outline-none'
            />
            <button
              type='button'
              onClick={() => setShowCookie((v) => !v)}
              disabled={busy || !cookie}
              className='px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40'
            >
              {showCookie ? '隐藏' : '显示'}
            </button>
          </div>
          <div className='flex items-center gap-3'>
            <button
              type='button'
              onClick={() => void importCookie()}
              disabled={busy || !cookie.trim()}
              className='px-3 py-1.5 text-xs font-medium text-white bg-green-600 hover:bg-green-700 rounded-lg transition-colors disabled:opacity-40'
            >
              {busy ? '校验中…' : '导入登录态'}
            </button>
            {msg && (
              <span
                className={`text-xs ${
                  msgOk
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                {msg}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
