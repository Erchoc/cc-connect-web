/**
 * 集中读取 import.meta.env，避免在组件里散落访问
 */
export const env = {
	ccBaseUrl: (import.meta.env.VITE_CC_BASE_URL as string | undefined) ?? '/api',
	ccBridgeWsUrl: (import.meta.env.VITE_CC_BRIDGE_URL as string | undefined) ?? '/bridge/ws',
	ccBridgePlatform: (import.meta.env.VITE_CC_BRIDGE_PLATFORM as string | undefined) ?? 'cc-console',
	mode: import.meta.env.MODE,
	dev: import.meta.env.DEV,
} as const;
