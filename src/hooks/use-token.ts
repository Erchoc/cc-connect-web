import { clearToken as _clear, setToken as _set, getToken } from '@/api';
/**
 * useToken —— 让 React 组件能响应 token 变化
 */
import { useCallback, useState, useSyncExternalStore } from 'react';

function subscribe(cb: () => void) {
	// 监听 storage 事件（跨 tab 同步）；同 tab 直接通过 setState 通知
	if (typeof window === 'undefined') return () => {};
	window.addEventListener('storage', cb);
	return () => window.removeEventListener('storage', cb);
}

function getSnapshot(): string | null {
	return getToken();
}

export function useToken() {
	const token = useSyncExternalStore(subscribe, getSnapshot, () => null);
	// 通过 useState 触发同 tab 重新渲染
	const [, force] = useState(0);
	const setTokenAndNotify = useCallback((t: string | null) => {
		_set(t);
		force((x) => x + 1);
	}, []);
	return {
		token,
		setToken: setTokenAndNotify,
		clearToken: () => {
			_clear();
			force((x) => x + 1);
		},
	};
}
