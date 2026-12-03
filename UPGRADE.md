# MoonTechLab/LunaTV + akiralereal/iptv 融合版维护与升级指南

## 目录结构（最小侵入设计）

本项目以 `MoonTechLab/LunaTV`（`upstream` 远程）为主项目，所有定制改动均收口到独立文件，原仓库文件仅保留极少量引入点，方便后续直接同步上游更新：

- **独立皮肤层**：
  - `src/styles/custom-theme.css`（Apple TV+ 影院毛玻璃深/浅双主题、圆角卡片、苹果蓝强调色与动效）
  - `src/app/layout.tsx`（仅追加 1 行 `import '@/styles/custom-theme.css';`）
- **IPTV 融合模块**：
  - `src/lib/fusion-defaults.ts`（首次初始化时自动开启网页直播、注入内置 IPTV 直播源与默认点播源）
  - `src/lib/config.ts`（仅在 `getInitConfig` 中追加 2 行调用）
  - `src/app/api/iptv/status/route.ts`（内置 IPTV 状态探测接口）
  - `src/app/api/iptv/yangshipin/route.ts`（央视频 Cookie 转交接口，仅管理员/站长可用）
  - `src/components/custom/IptvBridgeSection.tsx` + `src/components/UserMenu.tsx`（本地设置弹窗内增加内置 IPTV 状态与央视频 Cookie 导入区块）
- **单容器融合网关**：
  - `Dockerfile`（多阶段构建 LunaTV standalone + `akiralereal/iptv:<IPTV_TAG>` + Nginx 单端口入口；原上游文件备份于 `Dockerfile.lunatv-upstream`）
  - `fusion/entrypoint.sh`、`fusion/nginx.conf`、`fusion/default-sources.json`

## 同步上游 LunaTV 更新

```bash
git fetch upstream
git merge upstream/main
```

冲突通常只会出现在 `src/app/layout.tsx`、`src/lib/config.ts` 或 `src/components/UserMenu.tsx` 的 1~2 行引入位置，保留双方引入即可。

## 升级内置 akiralereal/iptv 版本

修改 `Dockerfile` 首行 `ARG IPTV_TAG=5.5.0`（或构建时传 `--build-arg IPTV_TAG=x.y.z`）即可拉取新版官方镜像重新打包。

## Zenavo / Docker 环境变量说明

| 变量名 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `USERNAME` | 否 | `admin` | 站长用户名（内置 Redis 模式下自动默认 `admin`） |
| `PASSWORD` | 是 | - | 登录密码 |
| `NEXT_PUBLIC_STORAGE_TYPE` | 否 | 自动启用内置 `redis` | 留空且未配置外部库时自动启动内置轻量 Redis（`redis://127.0.0.1:6379`）；也可手动设为 `kvrocks` / `redis` / `upstash` / `localstorage` |
| `KVROCKS_URL` / `REDIS_URL` | 外部存储模式必填 | - | 如 `redis://kvrocks:6666`，填写后将自动切换为连接外部数据库 |
| `EMBEDDED_REDIS` | 否 | `1` | 设为 `0` 可禁用内置 Redis |
| `NEXT_PUBLIC_SITE_NAME` | 否 | `LunaTV` | 站点标题与 PWA 名称 |
| `IPTV_PASS` | 推荐 | 空 | 启用后可通过 `/<IPTV_PASS>/admin` 访问 IPTV 独立管理后台（裸 `/admin` 永远归 LunaTV 管理面板所有） |
| `mhost` / `PUBLIC_URL` | 否 | 自动识别请求头 | 留空时：站内播放走 `127.0.0.1` 零延迟回环，外部播放器按 HTTPS 请求头自动拼接域名 |
| `PORT` | 否 | `8080` | 对外暴露的统一端口 |

持久化挂载目录（仅需 1 个卷）：
- `lunatv-fusion`：`/iptv/data`（同时存放 IPTV 缓存数据与内置 Redis AOF 持久化目录 `/iptv/data/redis`）
