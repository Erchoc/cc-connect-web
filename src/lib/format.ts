/**
 * 格式化工具
 */

export function formatBytes(n: number): string {
	if (!Number.isFinite(n) || n <= 0) return '0 B';
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	let i = 0;
	let v = n;
	while (v >= 1024 && i < units.length - 1) {
		v /= 1024;
		i++;
	}
	return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDuration(secs: number): string {
	if (!Number.isFinite(secs) || secs < 0) return '—';
	const d = Math.floor(secs / 86400);
	const h = Math.floor((secs % 86400) / 3600);
	const m = Math.floor((secs % 3600) / 60);
	const s = Math.floor(secs % 60);
	const parts: string[] = [];
	if (d) parts.push(`${d}d`);
	if (h) parts.push(`${h}h`);
	if (m) parts.push(`${m}m`);
	if (s || !parts.length) parts.push(`${s}s`);
	return parts.join(' ');
}

export function formatRelative(iso: string): string {
	const t = Date.parse(iso);
	if (!Number.isFinite(t)) return '—';
	const diff = (Date.now() - t) / 1000;
	if (diff < 60) return `${Math.floor(diff)}s 前`;
	if (diff < 3600) return `${Math.floor(diff / 60)}m 前`;
	if (diff < 86400) return `${Math.floor(diff / 3600)}h 前`;
	return `${Math.floor(diff / 86400)}d 前`;
}

export function shortId(id: string, head = 4, tail = 4): string {
	if (!id || id.length <= head + tail + 1) return id;
	return `${id.slice(0, head)}…${id.slice(-tail)}`;
}
