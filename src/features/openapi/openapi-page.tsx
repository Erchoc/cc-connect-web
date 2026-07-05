import { apiFetch, getStatus } from '@/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useEffect, useMemo, useState } from 'react';
import { type ApiEndpoint, apiEndpoints } from './api-catalog';
import './openapi.css';

interface RequestResult {
	status: 'idle' | 'loading' | 'success' | 'error';
	text: string;
	url?: string;
}

function buildInitialQuery(endpoint: ApiEndpoint) {
	return Object.fromEntries(
		(endpoint.queryParams ?? []).map((param) => [param.name, param.defaultValue ?? '']),
	);
}

function buildPath(
	endpoint: ApiEndpoint,
	pathValues: Record<string, string>,
	queryValues: Record<string, string>,
) {
	let path = endpoint.path;
	for (const param of endpoint.pathParams ?? []) {
		path = path.replace(
			`{${param.name}}`,
			encodeURIComponent(pathValues[param.name]?.trim() ?? ''),
		);
	}

	const query = new URLSearchParams();
	for (const param of endpoint.queryParams ?? []) {
		const value = queryValues[param.name]?.trim();
		if (value) query.set(param.name, value);
	}

	const queryText = query.toString();
	return queryText ? `${path}?${queryText}` : path;
}

function buildRequestPath(endpoint: ApiEndpoint, path: string) {
	if (endpoint.scope === 'Management') return path;
	if (endpoint.scope === 'Bridge') return `/bridge${path}`;
	if (endpoint.scope === 'Webhook') return path;
	return path;
}

function formatError(error: unknown) {
	if (error instanceof Error) return error.message;
	return String(error);
}

const categoryOrder = [
	'System',
	'Projects',
	'Sessions',
	'Providers',
	'Heartbeat',
	'Users',
	'Cron',
	'Skills',
	'Bridge',
	'Setup',
	'Timer',
	'Relay',
	'Webhook',
	'Other',
];

function getEndpointCategory(endpoint: ApiEndpoint) {
	if (endpoint.scope === 'Webhook') return 'Webhook';
	if (endpoint.scope === 'Bridge') return 'Bridge';
	if (endpoint.path.startsWith('/setup/')) return 'Setup';
	if (endpoint.path.startsWith('/providers')) return 'Providers';
	if (endpoint.path.includes('/providers') || endpoint.path.includes('/model')) return 'Providers';
	if (endpoint.path.includes('/heartbeat')) return 'Heartbeat';
	if (endpoint.path.includes('/users')) return 'Users';
	if (endpoint.path.startsWith('/cron')) return 'Cron';
	if (endpoint.path.startsWith('/timer')) return 'Timer';
	if (endpoint.path.startsWith('/relay')) return 'Relay';
	if (endpoint.path.startsWith('/skills')) return 'Skills';
	if (endpoint.path.includes('/sessions') || endpoint.path === '/sessions') return 'Sessions';
	if (endpoint.path.startsWith('/projects')) return 'Projects';
	if (
		['/status', '/agents', '/restart', '/reload', '/config', '/settings'].includes(endpoint.path)
	) {
		return 'System';
	}
	return 'Other';
}

function groupEndpoints(endpoints: ApiEndpoint[]) {
	const groups = new Map<string, ApiEndpoint[]>();
	for (const endpoint of endpoints) {
		const category = getEndpointCategory(endpoint);
		groups.set(category, [...(groups.get(category) ?? []), endpoint]);
	}
	return [...groups.entries()].sort(
		([left], [right]) => categoryOrder.indexOf(left) - categoryOrder.indexOf(right),
	);
}

export function OpenApiPage() {
	const [selectedId, setSelectedId] = useState(apiEndpoints[0]?.id ?? '');
	const selected = useMemo(
		() => apiEndpoints.find((endpoint) => endpoint.id === selectedId) ?? apiEndpoints[0],
		[selectedId],
	);
	const wiredCount = useMemo(
		() => apiEndpoints.filter((endpoint) => endpoint.status === 'wired').length,
		[],
	);
	const endpointGroups = useMemo(() => groupEndpoints(apiEndpoints), []);
	const [pathValues, setPathValues] = useState<Record<string, string>>({});
	const [queryValues, setQueryValues] = useState<Record<string, string>>(() =>
		buildInitialQuery(selected),
	);
	const [bodyText, setBodyText] = useState(selected.defaultBody ?? '');
	const [result, setResult] = useState<RequestResult>({ status: 'idle', text: '' });

	useEffect(() => {
		setPathValues({});
		setQueryValues(buildInitialQuery(selected));
		setBodyText(selected.defaultBody ?? '');
		setResult({ status: 'idle', text: '' });
	}, [selected]);

	const requestPath = useMemo(
		() => buildPath(selected, pathValues, queryValues),
		[selected, pathValues, queryValues],
	);
	const missingRequiredParam = (selected.pathParams ?? []).some(
		(param) => param.required && !pathValues[param.name]?.trim(),
	);
	const disabledReason =
		selected.method === 'WS'
			? 'WebSocket 协议请在 Bridge 客户端中测试'
			: selected.scope === 'Unix Socket'
				? 'Unix Socket 不能从浏览器直接请求'
				: '';
	const canSendEndpoint = !disabledReason;

	async function sendRequest() {
		if (!canSendEndpoint || missingRequiredParam || result.status === 'loading') return;

		const targetPath = buildRequestPath(selected, requestPath);
		setResult({ status: 'loading', text: '请求中...', url: targetPath });
		try {
			let body: unknown;
			if (selected.method !== 'GET' && bodyText.trim()) {
				body = JSON.parse(bodyText);
			}
			const method = selected.method === 'WS' ? 'GET' : selected.method;
			let data: unknown;
			if (selected.scope === 'Bridge') {
				const status = await getStatus();
				const bridgeToken = status.bridge?.token;
				const bridgePath =
					bridgeToken && !targetPath.includes('token=')
						? `${targetPath}${targetPath.includes('?') ? '&' : '?'}token=${encodeURIComponent(bridgeToken)}`
						: targetPath;
				data = await apiFetch<unknown>(new URL(bridgePath, window.location.origin).toString(), {
					method,
					body,
				});
			} else if (selected.scope === 'Webhook') {
				data = await apiFetch<unknown>(new URL(targetPath, window.location.origin).toString(), {
					method,
					body,
					enveloped: false,
				});
			} else {
				data = await apiFetch<unknown>(targetPath, { method, body });
			}
			setResult({
				status: 'success',
				text: JSON.stringify(data, null, 2),
				url: targetPath,
			});
		} catch (error) {
			setResult({
				status: 'error',
				text: formatError(error),
				url: targetPath,
			});
		}
	}

	return (
		<div className="openapi-shell">
			<header className="openapi-head">
				<div>
					<h1>OpenAPI</h1>
					<p>cc-connect 全接口清单；未封装接口也可用通用请求器直接调试。</p>
				</div>
				<div className="openapi-count">
					{wiredCount}/{apiEndpoints.length} wrappers
				</div>
			</header>

			<section className="openapi-layout">
				<div className="openapi-list" aria-label="接口列表">
					{endpointGroups.map(([category, endpoints]) => (
						<div className="openapi-group" key={category}>
							<div className="openapi-group-head">
								<span>{category}</span>
								<small>{endpoints.length}</small>
							</div>
							{endpoints.map((endpoint) => (
								<button
									type="button"
									className={`openapi-row${endpoint.id === selected.id ? ' is-active' : ''}${
										endpoint.status === 'pending' ? ' is-pending' : ''
									}`}
									key={endpoint.id}
									onClick={() => setSelectedId(endpoint.id)}
								>
									<span className={`openapi-method is-${endpoint.method.toLowerCase()}`}>
										{endpoint.method}
									</span>
									<span className="openapi-row-main">
										<span>
											<code>{endpoint.path}</code>
											<em>{endpoint.scope}</em>
											{endpoint.status === 'pending' ? <strong>未封装</strong> : null}
										</span>
										<small>{endpoint.summary}</small>
									</span>
								</button>
							))}
						</div>
					))}
				</div>

				<div className="openapi-request">
					<div className="openapi-request-head">
						<div>
							<span className={`openapi-method is-${selected.method.toLowerCase()}`}>
								{selected.method}
							</span>
							<code>{selected.path}</code>
							<span className={`openapi-status is-${selected.status}`}>
								{selected.status === 'wired' ? '已封装' : '通用请求'}
							</span>
						</div>
						<Button
							type="button"
							size="sm"
							onClick={sendRequest}
							disabled={!canSendEndpoint || missingRequiredParam || result.status === 'loading'}
							title={disabledReason}
						>
							{result.status === 'loading'
								? '发送中'
								: disabledReason
									? '不可直接请求'
									: '发送请求'}
						</Button>
					</div>

					<div className="openapi-meta">
						<span>{selected.scope}</span>
						<span>base: {selected.basePath || selected.path}</span>
						<span>{selected.caller}</span>
						<span>{selected.source}</span>
					</div>
					{selected.status === 'pending' ? (
						<div className="openapi-note">
							该接口尚未封装成前端 wrapper；这里会使用通用请求器直接请求。
							{disabledReason ? ` ${disabledReason}。` : ''}
						</div>
					) : null}

					<div className="openapi-form">
						{(selected.pathParams ?? []).map((param) => (
							<label
								className="openapi-field"
								htmlFor={`openapi-${selected.id}-path-${param.name}`}
								key={param.name}
							>
								<span>{param.label}</span>
								<Input
									id={`openapi-${selected.id}-path-${param.name}`}
									value={pathValues[param.name] ?? ''}
									placeholder={param.placeholder}
									onChange={(event) =>
										setPathValues((current) => ({
											...current,
											[param.name]: event.target.value,
										}))
									}
								/>
							</label>
						))}

						{(selected.queryParams ?? []).map((param) => (
							<label
								className="openapi-field"
								htmlFor={`openapi-${selected.id}-query-${param.name}`}
								key={param.name}
							>
								<span>{param.label}</span>
								<Input
									id={`openapi-${selected.id}-query-${param.name}`}
									value={queryValues[param.name] ?? ''}
									placeholder={param.placeholder}
									onChange={(event) =>
										setQueryValues((current) => ({
											...current,
											[param.name]: event.target.value,
										}))
									}
								/>
							</label>
						))}

						{selected.method !== 'GET' && selected.method !== 'WS' ? (
							<label className="openapi-field is-wide" htmlFor={`openapi-${selected.id}-body`}>
								<span>JSON body</span>
								<Textarea
									id={`openapi-${selected.id}-body`}
									value={bodyText}
									onChange={(event) => setBodyText(event.target.value)}
								/>
							</label>
						) : null}
					</div>

					<div className="openapi-url">
						<span>{selected.basePath || 'direct'}</span>
						<code>{buildRequestPath(selected, requestPath)}</code>
					</div>

					<div className={`openapi-result is-${result.status}`}>
						<div>
							<strong>Response</strong>
							{result.url ? <code>{result.url}</code> : null}
						</div>
						<pre>{result.text || selected.response}</pre>
					</div>
				</div>
			</section>
		</div>
	);
}
