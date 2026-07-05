/**
 * HTTP fetch wrapper + token 管理 + 错误归一
 * - 集中 base URL（开发期 = VITE_CC_BASE_URL，生产期走 BFF）
 * - 鉴权自动从 localStorage 取 cc_token（可用 setToken / clearToken 切）
 * - 响应统一抛 ApiError
 */

let _baseUrl: string = (import.meta.env.VITE_CC_BASE_URL ?? '/api').replace(/\/+$/, '');
let _token: string | null = null;

/** 切换 base URL（生产期切 BFF 时调用） */
export function setBaseUrl(url: string) {
	_baseUrl = url.replace(/\/+$/, '');
}
export function getBaseUrl() {
	return _baseUrl;
}

export function setToken(token: string | null) {
	_token = token;
	if (token == null) localStorage.removeItem('cc_token');
	else localStorage.setItem('cc_token', token);
}

export function getToken(): string | null {
	if (_token) return _token;
	if (typeof window !== 'undefined') {
		_token = localStorage.getItem('cc_token');
	}
	return _token;
}

export function clearToken() {
	setToken(null);
}

// ── 错误 ────────────────────────────────────────────────────────────
export class ApiError extends Error {
	override readonly name = 'ApiError';
	constructor(
		message: string,
		public readonly status?: number,
	) {
		super(message);
	}
}

// ── fetch wrapper ────────────────────────────────────────────────────
export interface ApiOptions {
	method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
	body?: unknown;
	/** 是否接受 ApiResponse 封装（Management/Bridge REST 都用；Unix-socket/WEB 不用） */
	enveloped?: boolean;
	signal?: AbortSignal;
	/** 透传 query string，不进入 Authorization 头（?token= 路径） */
	queryToken?: boolean;
}

export async function apiFetch<T>(path: string, opts: ApiOptions = {}): Promise<T> {
	const method = opts.method ?? 'GET';
	const token = getToken();
	const headers: Record<string, string> = {};
	if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
	if (token && !opts.queryToken) headers.Authorization = `Bearer ${token}`;

	let url: string;
	if (path.startsWith('http://') || path.startsWith('https://')) {
		url = path;
	} else {
		url = _baseUrl + (path.startsWith('/') ? path : `/${path}`);
	}
	if (opts.queryToken && token)
		url += `${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;

	const init: RequestInit = { method, headers };
	if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
	if (opts.signal) init.signal = opts.signal;

	let resp: Response;
	try {
		resp = await fetch(url, init);
	} catch (error: unknown) {
		const message = error instanceof Error ? error.message : 'unknown';
		throw new ApiError(`network error: ${message}`, 0);
	}

	if (resp.status === 401) {
		throw new ApiError('unauthorized', 401);
	}

	const ct = resp.headers.get('content-type') ?? '';
	const raw = ct.includes('application/json') ? await resp.json() : await resp.text();

	if (!resp.ok) {
		const msg = typeof raw === 'string' ? raw : (raw?.error ?? `HTTP ${resp.status}`);
		throw new ApiError(msg, resp.status);
	}

	if (opts.enveloped === false) {
		// 不封装，直接返回 raw（Unix-socket / Webhook）
		return raw as T;
	}

	// 默认期望 ApiOk / ApiError
	if (raw && typeof raw === 'object' && 'ok' in raw) {
		const envelope = raw as { ok: boolean; data?: unknown; error?: string };
		if (envelope.ok === true) return envelope.data as T;
		throw new ApiError(envelope.error ?? 'unknown error', resp.status);
	}

	// 容错：兼容非封装响应
	return raw as T;
}

/** 透传 Unix-socket 风格的"非封装"调用（返回 raw JSON） */
export async function rawFetch<T>(
	path: string,
	opts: Omit<ApiOptions, 'enveloped'> = {},
): Promise<T> {
	return apiFetch<T>(path, { ...opts, enveloped: false });
}
