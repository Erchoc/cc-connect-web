/**
 * status —— 登录校验、Bridge token 与服务级元信息
 */
import { apiFetch } from './http';
import type { GetStatusResponse } from './protocol';

export async function getStatus() {
	return apiFetch<GetStatusResponse['data']>('/status');
}
