import { getToken } from '@/api';
import type {
	BridgeMessageIn,
	BridgeToAdapter,
	ProjectSession,
	RegisterRequest,
} from '@/api/protocol';
import { env } from '@/lib/env';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type BridgeConnectionState = 'idle' | 'connecting' | 'connected' | 'error';

export interface BridgeEventState {
	state: BridgeConnectionState;
	error?: string;
	typing: boolean;
	messages: BridgeChatMessage[];
	activities: BridgeActivity[];
}

export interface BridgeChatMessage {
	id: string;
	replyCtx: string;
	role: string;
	content: string;
	timestamp: string;
	pending?: boolean;
}

export interface BridgeActivity {
	id: string;
	replyCtx?: string;
	kind: 'thinking' | 'progress' | 'tool' | 'card' | 'buttons';
	title: string;
	content: string;
	timestamp: string;
	pending?: boolean;
}

export interface BridgeSendInput {
	content: string;
	msgId: string;
	replyCtx: string;
	projectName: string;
	session: ProjectSession;
}

function getSocketUrl(bridgeToken?: string) {
	const url = new URL(env.ccBridgeWsUrl, window.location.href);
	if (url.protocol === 'http:') url.protocol = 'ws:';
	if (url.protocol === 'https:') url.protocol = 'wss:';
	const token = bridgeToken || getToken();
	if (token) url.searchParams.set('token', token);
	return url.toString();
}

function registerPayload(projectName: string): RegisterRequest {
	return {
		type: 'register',
		platform: env.ccBridgePlatform,
		project: projectName,
		capabilities: [
			'text',
			'card',
			'buttons',
			'typing',
			'update_message',
			'preview',
			'delete_message',
			'reconstruct_reply',
		],
		metadata: {
			adapter: 'cc-connect-web',
			progress_style: 'compact',
			supports_progress_card_payload: true,
			control_plane: ['capabilities_snapshot_v1'],
			protocol_version: 1,
		},
	};
}

export function useBridgeEvents(
	projectName: string,
	selectedSession?: ProjectSession,
	bridgeToken?: string,
	tokenReady = true,
) {
	const [eventState, setEventState] = useState<BridgeEventState>({
		state: 'idle',
		typing: false,
		messages: [],
		activities: [],
	});
	const socketRef = useRef<WebSocket | null>(null);
	const sessionKey = selectedSession?.session_key;

	useEffect(() => {
		if (!tokenReady) {
			setEventState({
				state: projectName && sessionKey ? 'connecting' : 'idle',
				typing: false,
				messages: [],
				activities: [],
				error: undefined,
			});
			return;
		}

		if (!projectName || !sessionKey) {
			setEventState({ state: 'idle', typing: false, messages: [], activities: [] });
			return;
		}

		let closed = false;
		const socket = new WebSocket(getSocketUrl(bridgeToken));
		socketRef.current = socket;
		setEventState({ state: 'connecting', typing: false, messages: [], activities: [] });

		socket.addEventListener('open', () => {
			socket.send(JSON.stringify(registerPayload(projectName)));
		});

		socket.addEventListener('message', (message) => {
			if (closed) return;
			let payload: BridgeToAdapter;
			try {
				payload = JSON.parse(String(message.data)) as BridgeToAdapter;
			} catch {
				return;
			}

			if (payload.type === 'register_ack') {
				setEventState((current) => ({
					...current,
					state: payload.ok ? 'connected' : 'error',
					error: payload.ok ? undefined : payload.error,
				}));
				return;
			}

			if (payload.type === 'error') {
				setEventState((current) => ({ ...current, state: 'error', error: payload.message }));
				return;
			}

			if ('session_key' in payload && payload.session_key !== sessionKey) return;

			if (payload.type === 'preview_start') {
				socket.send(
					JSON.stringify({
						type: 'preview_ack',
						ref_id: payload.ref_id,
						preview_handle: payload.ref_id,
					}),
				);
				setEventState((current) =>
					upsertBridgeActivity(current, {
						id: payload.ref_id,
						replyCtx: payload.reply_ctx,
						kind: 'thinking',
						title: '思考与计划',
						content: payload.content,
						pending: true,
					}),
				);
				return;
			}

			if (payload.type === 'typing_start' || payload.type === 'typing_stop') {
				setEventState((current) => ({
					...current,
					typing: payload.type === 'typing_start',
					activities:
						payload.type === 'typing_start'
							? upsertActivity(current.activities, {
									id: `typing-${payload.reply_ctx}`,
									replyCtx: payload.reply_ctx,
									kind: 'thinking',
									title: '思考中',
									content: 'Agent 正在分析上下文并准备响应。',
									timestamp: new Date().toISOString(),
									pending: true,
								})
							: current.activities.map((activity) =>
									activity.id === `typing-${payload.reply_ctx}`
										? { ...activity, pending: false }
										: activity,
								),
				}));
				return;
			}

			if (payload.type === 'reply') {
				setEventState((current) =>
					upsertBridgeMessage(
						current,
						payload.reply_ctx,
						payload.reply_ctx,
						payload.content,
						false,
					),
				);
				return;
			}

			if (payload.type === 'reply_stream') {
				setEventState((current) =>
					upsertBridgeMessage(
						current,
						payload.preview_handle || payload.reply_ctx,
						payload.reply_ctx,
						payload.full_text || payload.delta,
						!payload.done,
					),
				);
				return;
			}

			if (payload.type === 'update_message') {
				setEventState((current) =>
					upsertBridgeActivity(current, {
						id: payload.preview_handle,
						kind: 'progress',
						title: '执行进度',
						content: payload.content,
						pending: true,
					}),
				);
				return;
			}

			if (payload.type === 'delete_message') {
				setEventState((current) => ({
					...current,
					messages: current.messages.filter((item) => item.id !== payload.preview_handle),
					activities: current.activities.filter((item) => item.id !== payload.preview_handle),
				}));
				return;
			}

			if (payload.type === 'card') {
				setEventState((current) =>
					upsertBridgeActivity(current, {
						id: `card-${payload.reply_ctx}-${current.activities.length}`,
						replyCtx: payload.reply_ctx,
						kind: 'card',
						title: payload.card.header?.title ?? '卡片',
						content: stringifyCompact(payload.card.elements),
						pending: false,
					}),
				);
				return;
			}

			if (payload.type === 'buttons') {
				setEventState((current) =>
					upsertBridgeActivity(current, {
						id: `buttons-${payload.reply_ctx}`,
						replyCtx: payload.reply_ctx,
						kind: 'buttons',
						title: '可选操作',
						content: payload.content,
						pending: false,
					}),
				);
			}
		});

		socket.addEventListener('error', () => {
			if (closed) return;
			setEventState((current) => ({
				...current,
				state: 'error',
				error: 'Bridge WebSocket 连接失败，Web 对话暂不可发送。',
			}));
		});

		socket.addEventListener('close', () => {
			if (closed) return;
			setEventState((current) => ({
				...current,
				state: current.state === 'connected' ? 'idle' : current.state,
			}));
		});

		return () => {
			closed = true;
			socket.close();
			if (socketRef.current === socket) socketRef.current = null;
		};
	}, [bridgeToken, projectName, sessionKey, tokenReady]);

	const sendMessage = useCallback((input: BridgeSendInput) => {
		const socket = socketRef.current;
		if (!socket || socket.readyState !== WebSocket.OPEN) {
			throw new Error('Bridge WebSocket 未连接，已阻止发送，避免消息被发回微信。');
		}

		const message: BridgeMessageIn = {
			type: 'message',
			msg_id: input.msgId,
			session_key: input.session.session_key,
			user_id: input.session.user_name || 'web-user',
			user_name: input.session.user_name || 'Web',
			content: input.content,
			reply_ctx: input.replyCtx,
			project: input.projectName,
		};
		socket.send(JSON.stringify(message));
	}, []);

	return useMemo(() => ({ ...eventState, sendMessage }), [eventState, sendMessage]);
}

function upsertBridgeMessage(
	current: BridgeEventState,
	id: string,
	replyCtx: string,
	content: string,
	pending: boolean,
): BridgeEventState {
	const timestamp = new Date().toISOString();
	const existing = current.messages.find((item) => item.id === id);
	if (!existing) {
		return {
			...current,
			typing: pending,
			messages: [
				...current.messages,
				{ id, replyCtx, role: 'assistant', content, timestamp, pending },
			],
		};
	}
	return {
		...current,
		typing: pending,
		messages: current.messages.map((item) =>
			item.id === id ? { ...item, replyCtx, content, pending, timestamp } : item,
		),
		activities: current.activities.map((activity) =>
			activity.replyCtx === replyCtx
				? { ...activity, pending: pending && activity.pending }
				: activity,
		),
	};
}

function upsertBridgeActivity(
	current: BridgeEventState,
	activity: Omit<BridgeActivity, 'timestamp'> & { timestamp?: string },
): BridgeEventState {
	const existing = current.activities.find((item) => item.id === activity.id);
	return {
		...current,
		activities: upsertActivity(current.activities, {
			...activity,
			replyCtx:
				activity.replyCtx ??
				existing?.replyCtx ??
				current.messages.at(-1)?.replyCtx ??
				current.activities.at(-1)?.replyCtx,
			timestamp: activity.timestamp ?? new Date().toISOString(),
		}),
	};
}

function upsertActivity(activities: BridgeActivity[], activity: BridgeActivity) {
	const existing = activities.find((item) => item.id === activity.id);
	if (!existing) return [...activities, activity];
	return activities.map((item) => (item.id === activity.id ? { ...item, ...activity } : item));
}

function stringifyCompact(value: unknown) {
	if (typeof value === 'string') return value;
	try {
		return JSON.stringify(value, null, 2);
	} catch {
		return String(value);
	}
}
