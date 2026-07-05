/**
 * 对接层总出口。
 * 后续迁移到 BFF 时，只改 http.ts 的 baseUrl，外部 import 保持不变。
 */
export * from './protocol';
export {
	apiFetch,
	rawFetch,
	getBaseUrl,
	setBaseUrl,
	getToken,
	setToken,
	clearToken,
	ApiError,
} from './http';

export { getStatus } from './status';
export {
	getProjects,
	getProjectSessions,
	getSessionDetail,
	switchSession,
} from './projects';
