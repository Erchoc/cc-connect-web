import { getProjectSessions, getProjects, getSessionDetail, getStatus, switchSession } from '@/api';
import type { ProjectSession } from '@/api/protocol';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/cn';
import { formatRelative, shortId } from '@/lib/format';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
	Bot,
	CheckCircle2,
	ChevronDown,
	Circle,
	FileSearch,
	FolderGit2,
	FolderPlus,
	GitBranch,
	Loader2,
	LogOut,
	MessageSquareText,
	Mic,
	PanelLeft,
	Pencil,
	Pin,
	Plus,
	RefreshCw,
	Search,
	Settings,
	SlidersHorizontal,
	TerminalSquare,
	Trash2,
	UserRound,
	Wifi,
} from 'lucide-react';
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import './chat.css';
import { type BridgeActivity, useBridgeEvents } from './use-bridge-events';

const SKELETON_KEYS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const THINKING_GRACE_MS = 15_000;
const PINNED_SESSIONS_STORAGE_KEY = 'cc-chat-pinned-sessions';
const SESSION_TITLES_STORAGE_KEY = 'cc-chat-session-title-overrides';
const MODEL_TIERS = [
	{ value: 'fast', label: '极速模型' },
	{ value: 'standard', label: '常规模型' },
	{ value: 'smart', label: '智慧模型' },
];
const SEARCH_RESULT_LIMIT = 8;
const KAMI_STATS = [
	['会话数', '653'],
	['消息数', '37,121'],
	['Token 总量', '22.5M'],
	['活跃天数', '52'],
	['当前连续', '1d'],
	['最长连续', '27d'],
	['高峰时段', '8 PM'],
	['常用模型', 'Claude Code'],
];
const HEATMAP_LEVELS = [
	0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 3, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
	0, 0, 0, 0, 0, 2, 0, 3, 2, 3, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 3, 1, 4, 3, 0,
	0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 3, 0, 2, 4, 0, 0, 2, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0,
	0, 0, 0, 2, 3, 0, 2, 4, 0, 0, 2, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 3, 3, 0, 0, 3,
	2, 2,
];
const HEATMAP_CELLS = HEATMAP_LEVELS.map((level, index) => ({
	id: `kami-heat-${index.toString().padStart(3, '0')}`,
	level,
}));

interface LocalTurn {
	id: string;
	projectName: string;
	sessionId: string;
	sessionKey: string;
	content: string;
	createdAt: string;
	status: 'sending' | 'thinking' | 'settled' | 'failed';
	error?: string;
	replyCtx: string;
}

interface RenderMessage {
	id: string;
	replyCtx?: string;
	role: string;
	content: string;
	timestamp: string;
	pending?: boolean;
	animate?: boolean;
	activities?: BridgeActivity[];
}

interface SendPayload {
	projectName: string;
	session: ProjectSession;
	message: string;
	turnId: string;
	createdAt: string;
	replyCtx: string;
}

function readPinnedSessionIds() {
	if (typeof window === 'undefined') return [];
	try {
		const raw = window.localStorage.getItem(PINNED_SESSIONS_STORAGE_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed)
			? parsed.filter((item): item is string => typeof item === 'string')
			: [];
	} catch {
		return [];
	}
}

function readSessionTitleOverrides() {
	if (typeof window === 'undefined') return {};
	try {
		const raw = window.localStorage.getItem(SESSION_TITLES_STORAGE_KEY);
		if (!raw) return {};
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
		return Object.fromEntries(
			Object.entries(parsed).filter(
				(entry): entry is [string, string] =>
					typeof entry[0] === 'string' && typeof entry[1] === 'string',
			),
		);
	} catch {
		return {};
	}
}

export function ChatWorkspace() {
	const queryClient = useQueryClient();
	const [projectName, setProjectName] = useState('');
	const [sessionId, setSessionId] = useState('');
	const [branchName, setBranchName] = useState('main');
	const [modelTier, setModelTier] = useState(MODEL_TIERS[0].value);
	const [draft, setDraft] = useState('');
	const [sidebarOpen, setSidebarOpen] = useState(false);
	const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
	const [searchOpen, setSearchOpen] = useState(false);
	const [searchQuery, setSearchQuery] = useState('');
	const [userMenuOpen, setUserMenuOpen] = useState(false);
	const [isNewSession, setIsNewSession] = useState(false);
	const [editingTitle, setEditingTitle] = useState(false);
	const [titleDraft, setTitleDraft] = useState('');
	const [localTurns, setLocalTurns] = useState<LocalTurn[]>([]);
	const [pinnedSessionIds, setPinnedSessionIds] = useState<string[]>(readPinnedSessionIds);
	const [sessionTitleOverrides, setSessionTitleOverrides] =
		useState<Record<string, string>>(readSessionTitleOverrides);
	const [sessionMenu, setSessionMenu] = useState<{
		sessionId: string;
		x: number;
		y: number;
	} | null>(null);
	const messageEndRef = useRef<HTMLDivElement | null>(null);
	const searchInputRef = useRef<HTMLInputElement | null>(null);
	const titleInputRef = useRef<HTMLInputElement | null>(null);
	const animatedMessageIdsRef = useRef<Set<string>>(new Set());
	const skipTitleSaveRef = useRef(false);
	const scrollSignatureRef = useRef('');

	useEffect(() => {
		const previousTheme = document.documentElement.getAttribute('data-theme');
		document.documentElement.classList.add('chat-route-active');
		document.documentElement.setAttribute('data-theme', 'light');
		return () => {
			document.documentElement.classList.remove('chat-route-active');
			if (previousTheme) document.documentElement.setAttribute('data-theme', previousTheme);
		};
	}, []);

	const projectsQuery = useQuery({
		queryKey: ['projects'],
		queryFn: () => getProjects(),
	});
	const statusQuery = useQuery({
		queryKey: ['status'],
		queryFn: () => getStatus(),
		staleTime: 30_000,
		refetchInterval: 30_000,
	});
	const projects = projectsQuery.data?.projects ?? [];
	const selectedProject = useMemo(
		() => projects.find((project) => project.name === projectName),
		[projectName, projects],
	);
	const branchOptions = useMemo(() => {
		const projectBranches = (selectedProject as { branches?: unknown } | undefined)?.branches;
		const branches = Array.isArray(projectBranches)
			? projectBranches.filter((branch): branch is string => typeof branch === 'string')
			: [];
		return Array.from(new Set(['main', ...branches]));
	}, [selectedProject]);

	useEffect(() => {
		if (!projectName && projects.length > 0) setProjectName(projects[0].name);
	}, [projectName, projects]);

	useEffect(() => {
		if (!branchOptions.includes(branchName)) setBranchName('main');
	}, [branchName, branchOptions]);

	const sessionsQuery = useQuery({
		queryKey: ['project-sessions', projectName],
		queryFn: () => getProjectSessions(projectName),
		enabled: Boolean(projectName),
		refetchInterval: 8_000,
	});
	const sessions = sessionsQuery.data?.sessions ?? [];
	const orderedSessions = useMemo(() => {
		return [...sessions].sort((left, right) => {
			const rightTime = toMillis(right.updated_at, 0);
			const leftTime = toMillis(left.updated_at, 0);
			if (rightTime !== leftTime) return rightTime - leftTime;
			return toMillis(right.created_at, 0) - toMillis(left.created_at, 0);
		});
	}, [sessions]);
	const pinnedIdSet = useMemo(() => new Set(pinnedSessionIds), [pinnedSessionIds]);
	const pinnedSessions = useMemo(
		() => orderedSessions.filter((session) => pinnedIdSet.has(session.id)),
		[pinnedIdSet, orderedSessions],
	);
	const recentSessions = useMemo(() => {
		return orderedSessions.filter((session) => !pinnedIdSet.has(session.id));
	}, [pinnedIdSet, orderedSessions]);
	const menuSession = useMemo(
		() => orderedSessions.find((session) => session.id === sessionMenu?.sessionId),
		[sessionMenu?.sessionId, orderedSessions],
	);
	const getDisplaySessionTitle = (session: ProjectSession) =>
		sessionTitleOverrides[session.id] || getSessionTitle(session);
	const searchResults = useMemo(() => {
		const query = searchQuery.trim().toLowerCase();
		const matches = (value: string | undefined) => !query || value?.toLowerCase().includes(query);
		const sessionResults = orderedSessions
			.filter((session) =>
				[
					sessionTitleOverrides[session.id] || getSessionTitle(session),
					session.user_name,
					session.chat_name,
					session.last_message?.content,
					session.session_key,
				].some(matches),
			)
			.slice(0, SEARCH_RESULT_LIMIT);
		const projectResults = projects
			.filter((project) => [project.name, project.agent_type].some(matches))
			.slice(0, SEARCH_RESULT_LIMIT);
		return { projectResults, sessionResults };
	}, [projects, searchQuery, sessionTitleOverrides, orderedSessions]);

	useEffect(() => {
		if (typeof window === 'undefined') return;
		window.localStorage.setItem(PINNED_SESSIONS_STORAGE_KEY, JSON.stringify(pinnedSessionIds));
	}, [pinnedSessionIds]);

	useEffect(() => {
		if (typeof window === 'undefined') return;
		window.localStorage.setItem(SESSION_TITLES_STORAGE_KEY, JSON.stringify(sessionTitleOverrides));
	}, [sessionTitleOverrides]);

	useEffect(() => {
		if (!editingTitle) return;
		const timer = window.setTimeout(() => {
			titleInputRef.current?.focus();
			titleInputRef.current?.select();
		}, 0);
		return () => window.clearTimeout(timer);
	}, [editingTitle]);

	useEffect(() => {
		function closeSessionMenu() {
			setSessionMenu(null);
			setUserMenuOpen(false);
		}

		function closeOnEscape(event: KeyboardEvent) {
			if (event.key === 'Escape') setSessionMenu(null);
			if (event.key === 'Escape') setUserMenuOpen(false);
		}

		window.addEventListener('click', closeSessionMenu);
		window.addEventListener('keydown', closeOnEscape);
		return () => {
			window.removeEventListener('click', closeSessionMenu);
			window.removeEventListener('keydown', closeOnEscape);
		};
	}, []);

	useEffect(() => {
		if (!searchOpen) return;
		const timer = window.setTimeout(() => searchInputRef.current?.focus(), 0);
		return () => window.clearTimeout(timer);
	}, [searchOpen]);

	useEffect(() => {
		function handleGlobalKeys(event: KeyboardEvent) {
			if (event.key === 'Escape' && searchOpen) {
				setSearchOpen(false);
				return;
			}
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
				event.preventDefault();
				setSearchOpen(true);
			}
		}

		window.addEventListener('keydown', handleGlobalKeys);
		return () => window.removeEventListener('keydown', handleGlobalKeys);
	}, [searchOpen]);

	useEffect(() => {
		if (orderedSessions.length === 0) {
			if (sessionId) setSessionId('');
			return;
		}
		if (isNewSession) return;
		if (sessionId && orderedSessions.some((session) => session.id === sessionId)) return;
		const active = orderedSessions.find((session) => session.active);
		setSessionId((active ?? orderedSessions[0]).id);
	}, [isNewSession, sessionId, orderedSessions]);

	const selectedSession = useMemo(
		() => orderedSessions.find((session) => session.id === sessionId),
		[sessionId, orderedSessions],
	);

	const detailQuery = useQuery({
		queryKey: ['session-detail', projectName, sessionId],
		queryFn: () => getSessionDetail(projectName, sessionId),
		enabled: Boolean(projectName && sessionId),
		refetchInterval: localTurns.some(
			(turn) =>
				turn.sessionId === sessionId && (turn.status === 'sending' || turn.status === 'thinking'),
		)
			? 1_500
			: 10_000,
	});

	const history = detailQuery.data?.history ?? [];
	const bridge = useBridgeEvents(
		projectName,
		selectedSession,
		statusQuery.data?.bridge?.token,
		statusQuery.isSuccess,
	);
	const renderedMessages = useMemo(() => {
		const merged = mergeMessages(
			history,
			localTurns,
			bridge.messages,
			bridge.activities,
			bridge.typing,
			sessionId,
		);
		for (const message of merged) {
			if (message.animate) animatedMessageIdsRef.current.add(message.id);
		}
		return merged.map((message) =>
			animatedMessageIdsRef.current.has(message.id) ? { ...message, animate: true } : message,
		);
	}, [bridge.activities, bridge.messages, bridge.typing, history, localTurns, sessionId]);
	const scrollSignature = useMemo(
		() =>
			renderedMessages
				.map(
					(message) =>
						`${message.id}:${message.content.length}:${message.pending ? 'p' : 'd'}:${message.activities?.length ?? 0}`,
				)
				.join('|'),
		[renderedMessages],
	);
	const contextUsagePct = useMemo(() => {
		const chars =
			draft.length + renderedMessages.reduce((total, message) => total + message.content.length, 0);
		const estimatedTokens = chars / 4;
		return Math.min(100, Math.max(0, Math.round((estimatedTokens / 80_000) * 100)));
	}, [draft, renderedMessages]);

	useEffect(() => {
		if (scrollSignatureRef.current === scrollSignature) return;
		scrollSignatureRef.current = scrollSignature;
		messageEndRef.current?.scrollIntoView({ block: 'end' });
	}, [scrollSignature]);

	useEffect(() => {
		setLocalTurns((current) =>
			current.filter((turn) => {
				if (turn.sessionId !== sessionId) return true;
				if (turn.status === 'failed') return true;
				const userPersisted = hasUserInHistory(history, turn.content, turn.createdAt);
				const assistantArrived =
					hasAssistantAfter(history, turn.createdAt) ||
					hasBridgeAssistantAfter(bridge.messages, turn.createdAt);
				if (userPersisted && (assistantArrived || turn.status === 'settled')) return false;
				return true;
			}),
		);
	}, [bridge.messages, history, sessionId]);

	useEffect(() => {
		const timers = localTurns
			.filter((turn) => turn.status === 'thinking')
			.map((turn) => {
				const elapsed = Date.now() - toMillis(turn.createdAt, Date.now());
				const delay = Math.max(0, THINKING_GRACE_MS - elapsed);
				return window.setTimeout(() => {
					setLocalTurns((current) =>
						current.map((item) =>
							item.id === turn.id && item.status === 'thinking'
								? { ...item, status: 'settled' }
								: item,
						),
					);
				}, delay);
			});

		return () => {
			for (const timer of timers) window.clearTimeout(timer);
		};
	}, [localTurns]);

	const switchMutation = useMutation({
		mutationFn: (session: ProjectSession) =>
			switchSession(projectName, { session_key: session.session_key, session_id: session.id }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ['project-sessions', projectName] });
		},
	});

	const sendMutation = useMutation({
		mutationFn: async (payload: SendPayload) => {
			bridge.sendMessage({
				content: payload.message,
				msgId: payload.turnId,
				replyCtx: payload.replyCtx,
				projectName: payload.projectName,
				session: payload.session,
			});
		},
		onMutate: (payload) => {
			setDraft('');
			setLocalTurns((current) => [
				...current.filter((turn) => turn.id !== payload.turnId),
				{
					id: payload.turnId,
					projectName: payload.projectName,
					sessionId: payload.session.id,
					sessionKey: payload.session.session_key,
					content: payload.message,
					createdAt: payload.createdAt,
					status: 'sending',
					replyCtx: payload.replyCtx,
				},
			]);
		},
		onSuccess: async (_data, payload) => {
			setLocalTurns((current) =>
				current.map((turn) =>
					turn.id === payload.turnId ? { ...turn, status: 'thinking' } : turn,
				),
			);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ['project-sessions', payload.projectName] }),
				queryClient.invalidateQueries({
					queryKey: ['session-detail', payload.projectName, payload.session.id],
				}),
			]);
		},
		onError: (error, payload) => {
			setLocalTurns((current) =>
				current.map((turn) =>
					turn.id === payload.turnId
						? {
								...turn,
								status: 'failed',
								error: error instanceof Error ? error.message : '发送失败',
							}
						: turn,
				),
			);
		},
	});

	const canSend = Boolean(
		projectName &&
			selectedSession &&
			draft.trim() &&
			bridge.state === 'connected' &&
			!sendMutation.isPending &&
			!switchMutation.isPending,
	);
	const headerStatusText = sendMutation.error
		? sendMutation.error.message
		: !selectedSession || bridge.state === 'connected'
			? ''
			: bridge.state === 'connecting'
				? 'Web 对话通道连接中'
				: bridge.error || 'Web 对话通道未就绪';

	function selectProject(nextProject: string, options: { keepNewSession?: boolean } = {}) {
		setProjectName(nextProject);
		setSessionId('');
		setBranchName('main');
		setIsNewSession(Boolean(options.keepNewSession));
		setSidebarOpen(false);
	}

	function selectSession(nextSession: ProjectSession) {
		setIsNewSession(false);
		setSessionId(nextSession.id);
		setEditingTitle(false);
		setSidebarOpen(false);
	}

	function startNewSession() {
		setIsNewSession(true);
		setSessionId('');
		setDraft('');
		setEditingTitle(false);
		setSidebarOpen(false);
	}

	function toggleSidebar() {
		if (window.matchMedia('(max-width: 1023px)').matches) {
			setSidebarOpen((open) => !open);
			return;
		}
		setSidebarCollapsed((collapsed) => !collapsed);
	}

	function openSearch() {
		setSearchQuery('');
		setSearchOpen(true);
	}

	function closeSearch() {
		setSearchOpen(false);
	}

	function selectProjectFromSearch(nextProject: string) {
		selectProject(nextProject, { keepNewSession: true });
		closeSearch();
	}

	function selectSessionFromSearch(nextSession: ProjectSession) {
		selectSession(nextSession);
		closeSearch();
	}

	function openSessionMenu(session: ProjectSession, x: number, y: number) {
		setSessionMenu({
			sessionId: session.id,
			x: Math.min(x, window.innerWidth - 176),
			y: Math.min(y, window.innerHeight - 72),
		});
	}

	function togglePinnedSession(sessionId: string) {
		setPinnedSessionIds((current) =>
			current.includes(sessionId)
				? current.filter((id) => id !== sessionId)
				: [...current, sessionId],
		);
		setSessionMenu(null);
	}

	function beginRenameSession(session: ProjectSession) {
		setSessionMenu(null);
		setIsNewSession(false);
		setSessionId(session.id);
		setEditingTitle(true);
		setTitleDraft(getDisplaySessionTitle(session));
	}

	function saveSessionTitle() {
		if (skipTitleSaveRef.current) {
			skipTitleSaveRef.current = false;
			return;
		}
		if (!selectedSession) return;
		const nextTitle = titleDraft.trim();
		setEditingTitle(false);
		if (!nextTitle || nextTitle === getSessionTitle(selectedSession)) {
			setSessionTitleOverrides((current) => {
				const { [selectedSession.id]: _removed, ...rest } = current;
				return rest;
			});
			return;
		}
		setSessionTitleOverrides((current) => ({ ...current, [selectedSession.id]: nextTitle }));
	}

	function cancelSessionTitleEdit() {
		skipTitleSaveRef.current = true;
		setEditingTitle(false);
		setTitleDraft('');
	}

	function submitMessage() {
		const message = draft.trim();
		if (!canSend || !selectedSession || !message) return;
		const createdAt = new Date().toISOString();
		const turnId = `${selectedSession.id}-${Date.now()}`;
		sendMutation.mutate({
			projectName,
			session: selectedSession,
			message,
			turnId,
			replyCtx: `web-${turnId}`,
			createdAt,
		});
	}

	return (
		<div className={cn('chat-shell', sidebarCollapsed ? 'is-sidebar-collapsed' : '')}>
			<aside className={cn('chat-sidebar', sidebarOpen ? 'is-open' : '')}>
				<div className="sidebar-chrome">
					<button
						type="button"
						className="sidebar-tool"
						aria-label={sidebarCollapsed ? '展开侧栏' : '收起侧栏'}
						onClick={toggleSidebar}
					>
						<PanelLeft className="h-4 w-4" />
					</button>
					<button type="button" className="sidebar-tool" aria-label="全局搜索" onClick={openSearch}>
						<Search className="h-4 w-4" />
					</button>
				</div>

				<button type="button" className="sidebar-action" onClick={startNewSession}>
					<Plus className="h-4 w-4" />
					新建会话
				</button>
				<div className="sidebar-link">
					<SlidersHorizontal className="h-4 w-4" />
					自定义
				</div>
				<Link to="/openapi" className="sidebar-link">
					<ChevronDown className="h-4 w-4" />
					更多功能
				</Link>

				{pinnedSessions.length > 0 ? (
					<div className="sidebar-section sidebar-section-pinned">
						<div className="sidebar-label with-action">
							<span>Pinned</span>
							<button
								type="button"
								className="icon-button"
								aria-label="刷新会话"
								onClick={() => sessionsQuery.refetch()}
							>
								<RefreshCw
									className={cn('h-4 w-4', sessionsQuery.isFetching ? 'animate-spin' : '')}
								/>
							</button>
						</div>
						<div className="session-list">
							{pinnedSessions.map((session) => (
								<SessionRow
									active={!isNewSession && session.id === sessionId}
									key={session.id}
									onOpenMenu={openSessionMenu}
									onSelect={selectSession}
									pinned
									session={session}
									title={getDisplaySessionTitle(session)}
								/>
							))}
						</div>
					</div>
				) : null}

				<div className="sidebar-section min-h-0 flex-1">
					<div className="sidebar-label">
						<span>最近会话</span>
					</div>
					<div className="session-list">
						{sessionsQuery.isLoading ? <SkeletonRows count={5} /> : null}
						{!projectsQuery.isLoading && projects.length === 0 ? (
							<EmptyBlock title="没有项目" body="cc-connect 还没有可用项目。" />
						) : null}
						{recentSessions.map((session) => (
							<SessionRow
								active={!isNewSession && session.id === sessionId}
								key={session.id}
								onOpenMenu={openSessionMenu}
								onSelect={selectSession}
								pinned={false}
								session={session}
								title={getDisplaySessionTitle(session)}
							/>
						))}
						{!sessionsQuery.isLoading && projectName && recentSessions.length === 0 ? (
							<EmptyBlock title="暂无最近会话" body="新会话产生后会显示在这里。" />
						) : null}
					</div>
				</div>
				{userMenuOpen ? (
					<div className="sidebar-user-menu" onMouseDown={(event) => event.stopPropagation()}>
						<div className="sidebar-user-card">
							<span className="sidebar-user-avatar is-large">w</span>
							<span>
								<strong>无敌</strong>
								<small>Max 计划</small>
							</span>
						</div>
						<div className="sidebar-user-details">
							<span>
								项目 <strong>{projectName || '未选择'}</strong>
							</span>
							<span>
								分支 <strong>{branchName}</strong>
							</span>
							<span>
								模型 <strong>{MODEL_TIERS.find((tier) => tier.value === modelTier)?.label}</strong>
							</span>
						</div>
						<button type="button">
							<UserRound className="h-4 w-4" />
							账户信息
						</button>
						<button type="button">
							<Settings className="h-4 w-4" />
							偏好设置
						</button>
						<button type="button">
							<LogOut className="h-4 w-4" />
							退出登录
						</button>
					</div>
				) : null}
				<button
					type="button"
					className="sidebar-user"
					aria-expanded={userMenuOpen}
					onClick={(event) => {
						event.stopPropagation();
						setUserMenuOpen((open) => !open);
					}}
				>
					<span className="sidebar-user-avatar">w</span>
					<span className="min-w-0 truncate">无敌 · Max</span>
					<ChevronDown className="ml-auto h-3.5 w-3.5" />
				</button>
			</aside>
			{sidebarCollapsed ? (
				<button
					type="button"
					className="sidebar-expand-floating"
					aria-label="展开侧栏"
					onClick={() => setSidebarCollapsed(false)}
				>
					<PanelLeft className="h-4 w-4" />
				</button>
			) : null}
			{sessionMenu && menuSession ? (
				<div className="session-context-menu" style={{ left: sessionMenu.x, top: sessionMenu.y }}>
					<button type="button" onClick={() => togglePinnedSession(menuSession.id)}>
						<Pin className="h-3.5 w-3.5" />
						{pinnedIdSet.has(menuSession.id) ? '取消固定' : '固定会话'}
					</button>
					<button type="button" onClick={() => beginRenameSession(menuSession)}>
						<Pencil className="h-3.5 w-3.5" />
						重命名
					</button>
					<button type="button" disabled title="当前前端请求层尚未接入会话删除接口">
						<Trash2 className="h-3.5 w-3.5" />
						删除会话
					</button>
					<button type="button" disabled title="当前前端请求层尚未接入添加到项目接口">
						<FolderPlus className="h-3.5 w-3.5" />
						添加到项目
					</button>
				</div>
			) : null}
			{searchOpen ? (
				<div className="global-search-backdrop" onMouseDown={closeSearch}>
					<dialog
						open
						className="global-search"
						aria-label="全局搜索"
						onMouseDown={(event) => event.stopPropagation()}
					>
						<div className="global-search-input">
							<Search className="h-4 w-4" />
							<input
								ref={searchInputRef}
								value={searchQuery}
								placeholder="搜索项目、会话或最近消息"
								onChange={(event) => setSearchQuery(event.target.value)}
							/>
							<span>Esc</span>
						</div>
						<div className="global-search-results">
							{searchResults.projectResults.length > 0 ? (
								<section>
									<div className="global-search-label">项目</div>
									{searchResults.projectResults.map((project) => (
										<button
											type="button"
											key={project.name}
											className="global-search-row"
											onClick={() => selectProjectFromSearch(project.name)}
										>
											<FolderGit2 className="h-4 w-4" />
											<span>
												<strong>{project.name}</strong>
												<small>{project.agent_type || 'Claude Code'}</small>
											</span>
										</button>
									))}
								</section>
							) : null}
							{searchResults.sessionResults.length > 0 ? (
								<section>
									<div className="global-search-label">会话</div>
									{searchResults.sessionResults.map((session) => (
										<button
											type="button"
											key={session.id}
											className="global-search-row"
											onClick={() => selectSessionFromSearch(session)}
										>
											<MessageSquareText className="h-4 w-4" />
											<span>
												<strong>{getDisplaySessionTitle(session)}</strong>
												<small>
													{session.active ? 'active' : formatRelative(session.updated_at)}
													{pinnedIdSet.has(session.id) ? ' · pinned' : ''}
												</small>
											</span>
										</button>
									))}
								</section>
							) : null}
							{searchResults.projectResults.length === 0 &&
							searchResults.sessionResults.length === 0 ? (
								<div className="global-search-empty">
									<FileSearch className="h-4 w-4" />
									<span>没有匹配结果</span>
								</div>
							) : null}
						</div>
					</dialog>
				</div>
			) : null}

			<section className="chat-main">
				<header className="chat-header">
					<button
						type="button"
						className="icon-button lg:hidden"
						aria-label="打开侧栏"
						onClick={() => setSidebarOpen(true)}
					>
						<PanelLeft className="h-5 w-5" />
					</button>
					<div className="min-w-0 flex-1">
						<div className="chat-title">
							{editingTitle && selectedSession ? (
								<input
									ref={titleInputRef}
									value={titleDraft}
									aria-label="修改会话名"
									onChange={(event) => setTitleDraft(event.target.value)}
									onBlur={saveSessionTitle}
									onKeyDown={(event) => {
										if (event.key === 'Enter') saveSessionTitle();
										if (event.key === 'Escape') {
											event.preventDefault();
											cancelSessionTitleEdit();
										}
									}}
								/>
							) : (
								<button
									type="button"
									className="chat-title-text"
									disabled={!selectedSession || isNewSession}
									onClick={() => {
										if (selectedSession && !isNewSession) beginRenameSession(selectedSession);
									}}
								>
									{isNewSession
										? '新建会话'
										: selectedSession
											? getDisplaySessionTitle(selectedSession)
											: '对话工作台'}
								</button>
							)}
							{selectedSession && !isNewSession ? (
								<button
									type="button"
									className="chat-title-menu"
									aria-label="会话操作"
									onClick={(event) => {
										const rect = event.currentTarget.getBoundingClientRect();
										openSessionMenu(selectedSession, rect.left, rect.bottom + 6);
									}}
								>
									<ChevronDown className="h-3.5 w-3.5" />
								</button>
							) : null}
						</div>
						<div className="chat-subtitle">
							{projectName ? <span>{projectName}</span> : <span>选择项目后开始</span>}
							{selectedSession ? <span>{shortId(selectedSession.session_key, 16, 10)}</span> : null}
							{sessionsQuery.isFetching ? <span>同步会话中</span> : null}
							{headerStatusText ? (
								<span className="chat-status-warning">{headerStatusText}</span>
							) : null}
						</div>
					</div>
					<span className={cn('bridge-status', `is-${bridge.state}`)}>
						<Wifi className="h-3.5 w-3.5" />
						{bridge.state === 'connected'
							? 'Bridge 在线'
							: bridge.state === 'connecting'
								? 'Bridge 连接中'
								: 'Bridge 未就绪'}
					</span>
					{selectedSession && !selectedSession.active ? (
						<Button
							variant="outline"
							size="sm"
							disabled={switchMutation.isPending || sendMutation.isPending}
							onClick={() => switchMutation.mutate(selectedSession)}
						>
							{switchMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
							设为当前
						</Button>
					) : null}
				</header>

				<div className="message-panel">
					{detailQuery.isLoading ? (
						<div className="message-loading">
							<Loader2 className="h-5 w-5 animate-spin text-accent" />
							<span>加载历史中</span>
						</div>
					) : null}

					{!detailQuery.isLoading && (!selectedSession || isNewSession) ? (
						<EmptyConversation projectName={projectName} sessionsCount={orderedSessions.length} />
					) : null}

					{!detailQuery.isLoading &&
					selectedSession &&
					!isNewSession &&
					renderedMessages.length === 0 ? (
						<EmptyConversation
							sessionName={selectedSession.name}
							projectName={projectName}
							sessionsCount={orderedSessions.length}
						/>
					) : null}

					{renderedMessages.map((message) => (
						<MessageBubble
							key={message.id}
							role={message.role}
							content={message.content}
							timestamp={message.timestamp}
							pending={message.pending}
							animate={message.animate}
							activities={message.activities}
						/>
					))}
					<div ref={messageEndRef} />
				</div>

				<footer className="composer">
					<div className="composer-box">
						<div className="composer-context">
							<span>
								<FolderGit2 className="h-3.5 w-3.5" />
								<select
									aria-label="选择项目"
									value={projectName}
									disabled={projectsQuery.isLoading || projects.length === 0}
									onChange={(event) =>
										selectProject(event.target.value, { keepNewSession: isNewSession })
									}
								>
									<option value="">选择项目</option>
									{projects.map((project) => (
										<option value={project.name} key={project.name}>
											{project.name}
										</option>
									))}
								</select>
							</span>
							<span>
								<GitBranch className="h-3.5 w-3.5" />
								<select
									aria-label="选择分支"
									value={branchName}
									onChange={(event) => setBranchName(event.target.value)}
								>
									{branchOptions.map((branch) => (
										<option value={branch} key={branch}>
											{branch}
										</option>
									))}
								</select>
							</span>
						</div>
						<Textarea
							value={draft}
							disabled={!projectName || sendMutation.isPending}
							placeholder="写点什么，交给我处理..."
							onChange={(event) => setDraft(event.target.value)}
							onKeyDown={(event) => {
								if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing)
									return;
								event.preventDefault();
								submitMessage();
							}}
						/>
						<div className="composer-actions">
							<button type="button" className="composer-voice">
								<Mic className="h-3.5 w-3.5" />
								语音输入
							</button>
							<div className="composer-trailing">
								<select
									aria-label="选择模型档位"
									className="model-tier-select"
									value={modelTier}
									onChange={(event) => setModelTier(event.target.value)}
								>
									{MODEL_TIERS.map((tier) => (
										<option value={tier.value} key={tier.value}>
											{tier.label}
										</option>
									))}
								</select>
								<span
									className="context-usage-ring"
									style={
										{ '--usage': `${contextUsagePct}%` } as CSSProperties & {
											'--usage': string;
										}
									}
									title={`提示词使用占比 ${contextUsagePct}%`}
									aria-label={`提示词使用占比 ${contextUsagePct}%`}
								>
									<span />
								</span>
								{sendMutation.isPending ? (
									<Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
								) : null}
							</div>
						</div>
					</div>
				</footer>
			</section>
		</div>
	);
}

function SessionRow({
	session,
	active,
	pinned,
	title,
	onSelect,
	onOpenMenu,
}: {
	session: ProjectSession;
	active: boolean;
	pinned: boolean;
	title: string;
	onSelect: (session: ProjectSession) => void;
	onOpenMenu: (session: ProjectSession, x: number, y: number) => void;
}) {
	return (
		<button
			type="button"
			key={session.id}
			className={cn('session-row', active ? 'is-active' : '')}
			onClick={() => onSelect(session)}
			onContextMenu={(event) => {
				event.preventDefault();
				onOpenMenu(session, event.clientX, event.clientY);
			}}
			title="右键固定或取消固定会话"
		>
			<span className="session-title">
				{session.live ? (
					<CheckCircle2 className="h-3.5 w-3.5 text-green" />
				) : (
					<Circle className="h-3.5 w-3.5 text-fg-dim" />
				)}
				<span>{title}</span>
			</span>
			<span className="session-meta">
				{pinned ? <Pin className="h-3 w-3" /> : null}
				<span>{session.active ? 'active' : formatRelative(session.updated_at)}</span>
			</span>
		</button>
	);
}

function MessageBubble({
	role,
	content,
	timestamp,
	pending,
	animate,
	activities,
}: {
	role: string;
	content: string;
	timestamp: string;
	pending?: boolean;
	animate?: boolean;
	activities?: BridgeActivity[];
}) {
	const isUser = role === 'user';
	const shouldType = !isUser && Boolean((pending || animate) && content);
	const typedContent = useTypewriterText(content, shouldType);
	const visibleContent =
		(shouldType ? typedContent : content) || (pending ? 'Claude Code 正在思考' : '');
	const thinkingOnly = !isUser && Boolean(pending && !content);
	return (
		<article
			className={cn(
				'message-row',
				isUser ? 'from-user' : 'from-agent',
				pending && 'is-pending',
				thinkingOnly && 'is-thinking-only',
			)}
		>
			<div className="message-avatar">
				{pending ? (
					<Loader2 className="h-4 w-4 animate-spin" />
				) : isUser ? (
					<TerminalSquare className="h-4 w-4" />
				) : (
					<Bot className="h-4 w-4" />
				)}
			</div>
			<div className="message-content">
				<div className="message-meta">
					<span>{isUser ? '你' : role === 'error' ? '错误' : 'Claude Code'}</span>
					<span>{formatRelative(timestamp)}</span>
				</div>
				{thinkingOnly ? (
					<div className="thinking-strip">
						<span className="thinking-mark" aria-hidden="true" />
						<span>思考中</span>
					</div>
				) : (
					<div className="message-text">
						{visibleContent}
						{pending ? <span className="stream-caret" aria-hidden="true" /> : null}
					</div>
				)}
				{!isUser && activities && activities.length > 0 ? (
					<ActivityDetails activities={activities} />
				) : null}
			</div>
		</article>
	);
}

function ActivityDetails({ activities }: { activities: BridgeActivity[] }) {
	const pendingCount = activities.filter((activity) => activity.pending).length;
	return (
		<details className="activity-details">
			<summary>
				<span>
					<ChevronDown className="h-3.5 w-3.5 activity-chevron" />
					思考与工具
				</span>
				<span>{pendingCount ? `${pendingCount} 进行中` : `${activities.length} 项`}</span>
			</summary>
			<div className="activity-list">
				{activities.map((activity) => (
					<ActivityItem activity={activity} key={activity.id} />
				))}
			</div>
		</details>
	);
}

function ActivityItem({ activity }: { activity: BridgeActivity }) {
	const content = useTypewriterText(
		activity.content,
		Boolean(activity.pending && activity.content),
	);
	return (
		<details className="activity-item">
			<summary>
				<span className={cn('activity-kind', `is-${activity.kind}`)}>{activity.kind}</span>
				<span>{activity.title}</span>
				{activity.pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
			</summary>
			<pre>{content}</pre>
		</details>
	);
}

function useTypewriterText(text: string, enabled: boolean) {
	const [displayText, setDisplayText] = useState(text);

	useEffect(() => {
		if (!enabled) {
			setDisplayText(text);
			return;
		}
		setDisplayText((current) => (text.startsWith(current) ? current : ''));
	}, [enabled, text]);

	useEffect(() => {
		if (!enabled || displayText === text) return;
		const timer = window.setTimeout(() => {
			setDisplayText((current) => {
				if (!text.startsWith(current)) return text.slice(0, 1);
				return text.slice(0, current.length + 1);
			});
		}, 14);
		return () => window.clearTimeout(timer);
	}, [displayText, enabled, text]);

	return displayText;
}

function mergeMessages(
	history: Array<{ role: string; content: string; timestamp: string }>,
	localTurns: LocalTurn[],
	bridgeMessages: RenderMessage[],
	bridgeActivities: BridgeActivity[],
	bridgeTyping: boolean,
	sessionId: string,
): RenderMessage[] {
	const localTurnTimes = localTurns
		.filter((turn) => turn.sessionId === sessionId)
		.map((turn) => toMillis(turn.createdAt, 0) - 3000);
	const messages: RenderMessage[] = history.map((message, index) => ({
		id: `history-${sessionId}-${message.timestamp}-${index}`,
		role: message.role,
		content: message.content,
		timestamp: message.timestamp,
		animate:
			message.role !== 'user' &&
			localTurnTimes.some((turnTime) => toMillis(message.timestamp, 0) >= turnTime),
	}));

	for (const turn of localTurns.filter((item) => item.sessionId === sessionId)) {
		if (!hasUserInHistory(history, turn.content, turn.createdAt)) {
			messages.push({
				id: `${turn.id}-user`,
				role: 'user',
				content: turn.content,
				timestamp: turn.createdAt,
				pending: turn.status === 'sending',
			});
		}

		const assistantArrived =
			hasAssistantAfter(history, turn.createdAt) ||
			hasBridgeAssistantAfter(bridgeMessages, turn.createdAt);
		const shouldShowPlaceholder =
			!assistantArrived && (turn.status === 'sending' || turn.status === 'thinking');

		if (turn.status === 'failed' || shouldShowPlaceholder) {
			messages.push({
				id: `${turn.id}-assistant`,
				replyCtx: turn.replyCtx,
				role: turn.status === 'failed' ? 'error' : 'assistant',
				content:
					turn.status === 'failed'
						? (turn.error ?? '发送失败')
						: turn.status === 'sending'
							? '发送中'
							: '',
				timestamp: turn.createdAt,
				pending: turn.status !== 'failed',
				activities: ensureThinkingActivity(
					activitiesForReply(bridgeActivities, turn.replyCtx, true),
					turn.replyCtx,
					turn.status,
					turn.createdAt,
				),
			});
		}
	}

	for (const message of bridgeMessages) {
		const activities = message.pending
			? ensureThinkingActivity(
					activitiesForReply(bridgeActivities, message.replyCtx, true),
					message.replyCtx,
					'thinking',
					message.timestamp,
				)
			: activitiesForReply(bridgeActivities, message.replyCtx);
		if (!messages.some((item) => item.role !== 'user' && item.content === message.content)) {
			messages.push({ ...message, animate: true, activities });
		}
	}

	if (bridgeTyping && !messages.some((item) => item.pending && item.role !== 'user')) {
		const latestActivity = bridgeActivities.at(-1);
		messages.push({
			id: 'bridge-typing',
			replyCtx: latestActivity?.replyCtx,
			role: 'assistant',
			content: '',
			timestamp: new Date().toISOString(),
			pending: true,
			activities: ensureThinkingActivity(
				latestActivity?.replyCtx
					? activitiesForReply(bridgeActivities, latestActivity.replyCtx, true)
					: bridgeActivities,
				latestActivity?.replyCtx,
				'thinking',
				new Date().toISOString(),
			),
		});
	}

	return messages;
}

function activitiesForReply(
	activities: BridgeActivity[],
	replyCtx?: string,
	includeOrphans = false,
) {
	if (!replyCtx) return includeOrphans ? activities.filter((activity) => !activity.replyCtx) : [];
	const matched = activities.filter((activity) => activity.replyCtx === replyCtx);
	if (matched.length > 0 || !includeOrphans) return matched;
	return activities.filter((activity) => !activity.replyCtx && activity.pending);
}

function getSessionTitle(session: ProjectSession) {
	return (
		session.name ||
		session.chat_name ||
		session.user_name ||
		session.last_message?.content ||
		shortId(session.session_key, 8, 6)
	);
}

function ensureThinkingActivity(
	activities: BridgeActivity[],
	replyCtx: string | undefined,
	status: LocalTurn['status'],
	timestamp: string,
) {
	if (activities.length > 0 || status === 'failed') return activities;
	return [
		{
			id: `thinking-${replyCtx ?? timestamp}`,
			replyCtx,
			kind: 'thinking' as const,
			title: '思考中',
			content: '等待 Bridge 返回思考、工具调用或执行进度详情；收到后会在这里逐字显示。',
			timestamp,
			pending: true,
		},
	];
}

function hasUserInHistory(
	history: Array<{ role: string; content: string; timestamp: string }>,
	content: string,
	createdAt: string,
) {
	const created = toMillis(createdAt, Date.now()) - 3000;
	return history.some(
		(message) =>
			message.role === 'user' &&
			message.content.trim() === content.trim() &&
			toMillis(message.timestamp, 0) >= created,
	);
}

function hasAssistantAfter(
	history: Array<{ role: string; content: string; timestamp: string }>,
	createdAt: string,
) {
	const created = toMillis(createdAt, Date.now()) - 3000;
	return history.some(
		(message) => message.role !== 'user' && toMillis(message.timestamp, 0) >= created,
	);
}

function hasBridgeAssistantAfter(
	messages: Array<{ role: string; timestamp: string; content: string }>,
	createdAt: string,
) {
	const created = toMillis(createdAt, Date.now()) - 3000;
	return messages.some(
		(message) =>
			message.role !== 'user' &&
			message.content.trim().length > 0 &&
			toMillis(message.timestamp, Date.now()) >= created,
	);
}

function toMillis(value: string, fallback: number) {
	const parsed = Date.parse(value);
	return Number.isFinite(parsed) ? parsed : fallback;
}

function EmptyConversation({
	sessionName,
	projectName,
	sessionsCount,
}: {
	sessionName?: string;
	projectName?: string;
	sessionsCount?: number;
}) {
	return (
		<div className="empty-conversation">
			<div className="kami-welcome">
				<div className="kami-title">
					<span className="kami-mark" aria-hidden="true" />
					<h2>接下来做什么，无敌？</h2>
				</div>
				<p>
					{sessionName
						? '这个 session 还没有历史消息。'
						: projectName
							? '选择一个会话，或者先写下这次云端沙箱任务。'
							: '选择项目后开始和 cc-connect 对话。'}
				</p>
			</div>
			<div className="usage-card">
				<div className="usage-tabs">
					<span className="is-active">概览</span>
					<span>模型</span>
					<div>
						<span className="is-active">全部</span>
						<span>30天</span>
						<span>7天</span>
					</div>
				</div>
				<div className="usage-stats">
					{KAMI_STATS.map(([label, value], index) => (
						<div className="usage-stat" key={label}>
							<span>{label}</span>
							<strong>
								{label === '会话数' && sessionsCount != null && sessionsCount > 0
									? sessionsCount
									: value}
							</strong>
							{index === 7 && projectName ? <small>{projectName}</small> : null}
						</div>
					))}
				</div>
				<div className="usage-heatmap" aria-hidden="true">
					{HEATMAP_CELLS.map((cell) => (
						<span className={`is-${cell.level}`} key={cell.id} />
					))}
				</div>
				<p>云端沙箱会接管执行环境；你只需要选项目、分支，然后描述任务。</p>
			</div>
		</div>
	);
}

function EmptyBlock({ title, body }: { title: string; body: string }) {
	return (
		<div className="empty-block">
			<strong>{title}</strong>
			<span>{body}</span>
		</div>
	);
}

function SkeletonRows({ count }: { count: number }) {
	return (
		<>
			{SKELETON_KEYS.slice(0, count).map((key) => (
				<div key={key} className="skeleton-row" />
			))}
		</>
	);
}
