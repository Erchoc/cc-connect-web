# cc-connect-web

面向 cc-connect 的 Web 对话工作台与 OpenAPI 调试台（Vite + React 19 + TanStack Router）。

## 启动

```bash
pnpm install
cp .env.example .env       # 改 VITE_CC_BASE_URL / VITE_CC_BRIDGE_URL
pnpm dev
```

需要本机先启动 cc-connect（默认 Management :9820，Bridge :9810）。Vite 已配 proxy，浏览器打开 `http://localhost:5180` 即可。

## 取 token

```bash
grep -A1 '\[management\]' ~/.cc-connect/config.toml
```

把 `[management].token` 的值粘贴到登录页即可。

> 本仓库不提交任何真实 token、密钥或本地 `.env` 文件；`.env.example` 只保留默认开发地址。

## 目录结构

```
src/
├── app/         应用壳：providers / router / root layout
├── api/         对接层：protocol.ts 类型 + http.ts fetch wrapper + endpoint 模块
├── routes/      TanStack Router 文件路由，只做路由映射和鉴权守卫
├── features/    业务功能模块；chat/、openapi/ 内聚页面组件和局部样式
├── components/  共享基础 UI 组件
├── hooks/       共享 hooks
├── lib/         共享纯函数工具
└── styles/      全局 design tokens / base CSS；功能样式放回各 feature
```

## 迁移到 BFF

改 `src/api/http.ts` 的 `_baseUrl` 默认值即可。所有外部组件 / hooks 都不动。

## 阶段

- **当前** — Login + Chat Workspace + OpenAPI 接口调试页
- **已删除** — Preview / Projects / Bridge / Providers / Cron / Timer / Users / Skills 管理面
- **后续** — 单元测试 / E2E / SSR（迁控制面时）

## License

MIT
