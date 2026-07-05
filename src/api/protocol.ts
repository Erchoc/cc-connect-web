/**
 * cc-connect 全协议 TypeScript 类型定义
 * 来自 cc-connect v1.3.3 源码（core/bridge.go, management.go, api.go, webhook.go, cron.go, timer.go, relay.go, message.go）
 * 0 runtime，纯类型。前端只依赖此文件即可对接 cc-connect 全部外部接口。
 *
 * 涵盖 4 个服务：
 *  - Bridge WebSocket (协议：json/text frame)
 *  - Management HTTP REST  (路径：/api/v1/*)
 *  - Unix-socket API       (路径：/send, /cron/*, /timer/*, /relay/*, /sessions)
 *  - Webhook HTTP          (路径：/hook)
 */

// ═══════════════════════════════════════════════════════════════════════════
// 0. Common
// ═══════════════════════════════════════════════════════════════════════════

/** 三种 token 鉴权方式，任选其一 */
export type TokenAuth =
	| { headers: { Authorization: `Bearer ${string}` } }
	| { headers: { 'X-Bridge-Token': string } }
	| { query: { token: string } };

/** 通用响应封装（Management/Bridge REST 均用） */
export interface ApiOk<T> {
	ok: true;
	data: T;
}
export interface ApiError {
	ok: false;
	error: string;
}
export type ApiResponse<T> = ApiOk<T> | ApiError;

/** Unix-socket API 与 Webhook 的"非封装"响应 */
export interface RawOk {
	status: 'ok';
}
export interface RawAccepted {
	status: 'accepted';
	event: string;
}
export interface RawTriggered {
	id: string;
	status: 'triggered';
}

// ═══════════════════════════════════════════════════════════════════════════
// 1. Bridge WebSocket Protocol
// ═══════════════════════════════════════════════════════════════════════════

/** Adapter 注册时声明的能力。服务端会忽略白名单外的值；'text' 被自动加入 */
export type Capability =
	| 'text'
	| 'image'
	| 'file'
	| 'audio'
	| 'video'
	| 'card'
	| 'buttons'
	| 'typing'
	| 'update_message'
	| 'preview'
	| 'delete_message'
	| 'reconstruct_reply';

/** 服务端可读的 metadata key */
export interface BridgeMetadata {
	progress_style?: 'compact' | 'card' | 'legacy';
	supports_progress_card_payload?: boolean;
	adapter?: string;
	/** 含此 token 时服务端会推 capabilities_snapshot */
	control_plane?: ['capabilities_snapshot_v1'];
	protocol_version?: 1;
	[k: string]: unknown;
}

// ─── 1.1 Adapter → cc-connect (C→S) ─────────────────────────────────────

export interface RegisterRequest {
	type: 'register';
	platform: string; // required, non-empty
	capabilities: Capability[];
	project?: string;
	metadata?: BridgeMetadata;
}

export interface BridgeImageData {
	mime_type: string; // e.g. "image/png"
	data: string; // base64
	file_name?: string;
}
export interface BridgeFileData {
	mime_type: string;
	data: string;
	file_name: string; // REQUIRED for files
}
export interface BridgeAudioData {
	mime_type: string;
	data: string;
	format: 'ogg' | 'amr' | 'm4a' | 'mp3' | 'wav';
	duration?: number;
}

export interface BridgeMessageIn {
	type: 'message';
	msg_id: string;
	session_key: string; // {platform}:{scope}:{user_id}
	user_id: string;
	user_name?: string;
	content: string;
	reply_ctx: string; // opaque, echoed back in every reply
	project?: string;
	images?: BridgeImageData[];
	files?: BridgeFileData[];
	audio?: BridgeAudioData;
}

export interface CardActionIn {
	type: 'card_action';
	session_key: string;
	action: string; // "perm:allow" | "perm:deny" | "askq:..." | "cmd:..." | "nav:..." | "act:..."
	reply_ctx: string;
	project?: string;
}

export interface PreviewAckIn {
	type: 'preview_ack';
	ref_id: string;
	preview_handle: string;
}

export interface PingIn {
	type: 'ping';
	ts?: number;
}

export type AdapterToBridge =
	| RegisterRequest
	| BridgeMessageIn
	| CardActionIn
	| PreviewAckIn
	| PingIn;

// ─── 1.2 cc-connect → Adapter (S→C) ─────────────────────────────────────

export interface RegisterAckOk {
	type: 'register_ack';
	ok: true;
}
export interface RegisterAckErr {
	type: 'register_ack';
	ok: false;
	error: string;
}
export type RegisterAck = RegisterAckOk | RegisterAckErr;

export interface CapabilitiesSnapshot {
	type: 'capabilities_snapshot';
	v: 1;
	host: {
		id: string;
		hostname?: string;
		cc_connect_version?: string;
		commit?: string;
		build_time?: string;
	};
	projects: Array<{
		project: string;
		commands: Array<{
			name: string;
			description: string;
			source: 'builtin' | 'custom';
			requires_workspace: boolean;
			args_mode: 'text';
		}>;
	}>;
}

export interface BridgeReplyOut {
	type: 'reply';
	session_key: string;
	reply_ctx: string;
	content: string;
	format: 'text' | 'markdown';
}

export interface BridgeReplyStream {
	type: 'reply_stream';
	session_key: string;
	reply_ctx: string;
	delta: string;
	full_text: string;
	preview_handle: string;
	done: boolean;
}

export interface PreviewStartOut {
	type: 'preview_start';
	ref_id: string; // "prev-" + unix nanos
	session_key: string;
	reply_ctx: string;
	content: string;
}

export interface UpdateMessageOut {
	type: 'update_message';
	session_key: string;
	preview_handle: string;
	content: string;
}

export interface DeleteMessageOut {
	type: 'delete_message';
	session_key: string;
	preview_handle: string;
}

export interface CardOut {
	type: 'card';
	session_key: string;
	reply_ctx: string;
	card: BridgeCard;
}

export type CardColor =
	| 'blue'
	| 'green'
	| 'red'
	| 'orange'
	| 'purple'
	| 'grey'
	| 'turquoise'
	| 'violet'
	| 'indigo'
	| 'wathet'
	| 'yellow'
	| 'carmine';

export interface BridgeCard {
	header?: { title: string; color?: CardColor };
	elements: CardElement[];
}

export type CardElement =
	| { tag: 'markdown'; content: string }
	| { tag: 'divider' }
	| { tag: 'actions'; buttons: CardButton[]; layout?: 'row' | 'equal_columns' }
	| {
			tag: 'list_item';
			text: string;
			btn_text: string;
			btn_type: CardButtonType;
			btn_value: string;
	  }
	| {
			tag: 'select';
			placeholder: string;
			options: Array<{ text: string; value: string }>;
			init_value?: string;
	  }
	| {
			tag: 'note';
			text: string /** 服务端可能附带 note 的 tag 字段，重命名为 noteBadge */;
			noteBadge?: string;
	  };

export type CardButtonType = 'primary' | 'default' | 'danger';
export interface CardButton {
	text: string;
	btn_type: CardButtonType;
	value: string;
}

export interface ButtonsOut {
	type: 'buttons';
	session_key: string;
	reply_ctx: string;
	content: string;
	buttons: Array<Array<{ text: string; data: string }>>; // 2D: 内层是行
}

export interface TypingOut {
	type: 'typing_start' | 'typing_stop';
	session_key: string;
	reply_ctx: string;
}

export interface MediaOut {
	type: 'audio' | 'video' | 'image' | 'file';
	session_key: string;
	reply_ctx: string;
	data: string; // base64
	mime_type?: string;
	file_name?: string;
	format?: string;
}

export interface PongOut {
	type: 'pong';
	ts: number;
}
export interface BridgeErrorOut {
	type: 'error';
	code: string;
	message: string;
}

export type BridgeToAdapter =
	| RegisterAck
	| CapabilitiesSnapshot
	| BridgeReplyOut
	| BridgeReplyStream
	| PreviewStartOut
	| UpdateMessageOut
	| DeleteMessageOut
	| CardOut
	| ButtonsOut
	| TypingOut
	| MediaOut
	| PongOut
	| BridgeErrorOut;

// ─── 1.3 Bridge-side REST (/bridge/sessions*) ─────────────────────────────

export interface BridgeListSessionsResponse
	extends ApiOk<{
		sessions: Array<{ id: string; name: string; history_count: number }>;
		active_session_id: string;
	}> {}

export interface BridgeCreateSessionReq {
	session_key: string;
	name?: string;
	project?: string;
}
export interface BridgeCreateSessionResponse
	extends ApiOk<{
		id: string;
		name: string;
		message: 'session created';
	}> {}

export interface BridgeSessionDetailResponse
	extends ApiOk<{
		id: string;
		name: string;
		history: Array<{ role: string; content: string }>;
	}> {}

export interface BridgeDeleteSessionResponse extends ApiOk<{ message: 'session deleted' }> {}

export interface BridgeSessionSwitchReq {
	session_key: string;
	target: string; // session id or name
	project?: string;
}
export interface BridgeSessionSwitchResponse
	extends ApiOk<{
		message: 'session switched';
		active_session_id: string;
	}> {}

// ═══════════════════════════════════════════════════════════════════════════
// 2. Management REST (HTTP :9820 /api/v1/*)
// ═══════════════════════════════════════════════════════════════════════════

// ─── 2.1 /status /agents /restart /reload ────────────────────────────────
export interface GetStatusResponse
	extends ApiOk<{
		version: string;
		uptime_seconds: number;
		connected_platforms: string[];
		projects_count: number;
		bridge_adapters: Array<{
			platform: string;
			project: string; // empty if no engine match
			capabilities: string[];
		}>;
		bridge?: { enabled: boolean; port: number; path: string; token?: string; token_set: boolean };
	}> {}

export interface GetAgentsResponse
	extends ApiOk<{
		agents: string[]; // ListRegisteredAgents()
		platforms: string[]; // ListRegisteredPlatforms()
	}> {}

export interface RestartResponse extends ApiOk<{ message: 'restart initiated' }> {}
export interface ReloadResponse
	extends ApiOk<{
		message: 'config reloaded';
		projects_updated: string[];
	}> {}

// ─── 2.2 /projects ───────────────────────────────────────────────────────
export interface ProjectSummary {
	name: string;
	agent_type: string;
	platforms: string[];
	sessions_count: number;
	heartbeat_enabled: boolean;
}
export interface GetProjectsResponse extends ApiOk<{ projects: ProjectSummary[] }> {}

export interface GetProjectDetailResponse
	extends ApiOk<{
		name: string;
		agent_type: string;
		platforms: Array<{ type: string; connected: true }>;
		sessions_count: number;
		active_session_keys: string[];
		heartbeat?: {
			enabled: boolean;
			paused: boolean;
			interval_mins: number;
			session_key: string;
			only_when_idle?: boolean;
			silent?: boolean;
			run_count?: number;
			error_count?: number;
			skipped_busy?: number;
			last_error?: string;
			last_run?: string;
		};
		settings: {
			language: 'en' | 'zh' | 'zh-TW' | 'ja' | 'es';
			admin_from: string;
			disabled_commands: string[];
		};
		work_dir: string;
		agent_mode: string;
	}> {}

export type Language = 'en' | 'zh' | 'zh-TW' | 'ja' | 'es';
export interface PatchProjectReq {
	language?: Language;
	admin_from?: string;
	disabled_commands?: string[];
	work_dir?: string;
	mode?: 'default' | 'acceptEdits' | 'plan' | 'auto' | 'bypassPermissions' | 'dontAsk';
	agent_type?: string;
	show_context_indicator?: boolean;
	show_workdir_indicator?: boolean;
	reply_footer?: boolean;
	inject_sender?: boolean;
	platform_allow_from?: Record<string, string>;
}

export interface DeleteProjectResponse
	extends ApiOk<{
		message: string; // 'project "<name>" removed from config'
		restart_required: true;
	}> {}

// ─── 2.3 /projects/{name}/sessions* ─────────────────────────────────────
export interface ProjectSession {
	id: string;
	name: string;
	session_key: string;
	agent_type: string;
	active: boolean;
	live: boolean;
	platform?: string;
	history_count: number;
	created_at: string;
	updated_at: string;
	last_message?: { role: string; content: string; timestamp: string };
	user_name?: string;
	chat_name?: string;
}

export interface GetProjectSessionsResponse
	extends ApiOk<{
		sessions: ProjectSession[];
		active_keys: Record<string, string>;
	}> {}

export interface PostProjectSessionsReq {
	session_key: string;
	name?: string;
}
export interface PostProjectSessionsResponse
	extends ApiOk<{
		session_key: string;
		name: string;
	}> {}

export interface GetSessionDetailResponse
	extends ApiOk<{
		id: string;
		name: string;
		session_key: string;
		agent_session_id: string;
		agent_type: string;
		active: boolean;
		live: boolean;
		history_count: number;
		created_at: string;
		updated_at: string;
		history: Array<{ role: string; content: string; timestamp: string }>;
		platform?: string;
	}> {}

export interface PostSessionSwitchReq {
	session_key: string;
	session_id: string;
}
export interface PostSessionSwitchResponse
	extends ApiOk<{
		message: 'active session switched';
		active_session_id: string;
	}> {}

// ─── 2.4 /projects/{name}/send ──────────────────────────────────────────
export interface ProjectSendReq {
	session_key: string;
	message: string;
}
export interface ProjectSendResponse extends ApiOk<{ message: 'message sent' }> {}

// ─── 2.5 /projects/{name}/providers* ────────────────────────────────────
export interface GetProvidersResponse
	extends ApiOk<{
		providers: Array<{
			name: string;
			active: boolean;
			model: string;
			base_url: string;
		}>;
		active_provider: string;
	}> {}

export interface PostProviderReq {
	name: string; // required
	api_key?: string;
	base_url?: string;
	model?: string;
	thinking?: string;
	env?: Record<string, string>;
}
export interface ProviderActionResponse
	extends ApiOk<{
		name?: string;
		active_provider?: string;
		message: string;
	}> {}

export interface GetModelsResponse
	extends ApiOk<{
		models: string[];
		current: string;
	}> {}

export interface PostModelReq {
	model: string;
}
export interface PostModelResponse
	extends ApiOk<{
		model: string;
		message: 'model updated';
	}> {}

// ─── 2.6 /projects/{name}/heartbeat ─────────────────────────────────────
export interface GetHeartbeatResponse
	extends ApiOk<{
		enabled: boolean;
		paused: boolean;
		interval_mins: number;
		only_when_idle: boolean;
		session_key: string;
		silent: boolean;
		run_count: number;
		error_count: number;
		skipped_busy: number;
		last_error?: string;
		last_run?: string;
	}> {}
export interface PostHeartbeatIntervalReq {
	minutes: number /* >= 1 */;
}
export interface PostHeartbeatIntervalResponse
	extends ApiOk<{
		interval_mins: number;
		message: 'interval updated';
	}> {}
export type HeartbeatActionResponse = ApiOk<{ message: string }>;

// ─── 2.7 /projects/{name}/users ──────────────────────────────────────────
export interface UserRoleConfig {
	user_ids: string[];
	disabled_commands: string[];
	rate_limit?: { max_messages: number; window_secs: number };
}
export interface UserRolesSnapshot {
	default_role: string; // usually "member"
	roles: Record<string /* role name */, UserRoleConfig>;
}
export type GetUsersResponse = ApiOk<UserRolesSnapshot>;
export interface PatchUsersReq {
	default_role?: string;
	roles: Record<string, UserRoleConfig>;
}
export type PatchUsersResponse = ApiOk<{ message: 'users config updated' }>;

// ─── 2.8 /cron ───────────────────────────────────────────────────────────
export type CronMode =
	| 'default'
	| 'bypassPermissions'
	| 'acceptEdits'
	| 'plan'
	| 'auto'
	| 'dontAsk';

export type CronSessionMode = '' | 'reuse' | 'new_per_run' | 'new-per-run';

export interface CronJob {
	id: string;
	project: string;
	session_key: string;
	cron_expr: string;
	prompt: string;
	exec?: string;
	work_dir?: string;
	description: string;
	enabled: boolean;
	silent?: boolean;
	mute?: boolean;
	session_mode?: CronSessionMode;
	mode?: CronMode;
	timeout_mins?: number;
	created_at: string;
	last_run?: string;
	last_error?: string;
}

export type CronAddRequest = CronJob; // 入参字段与存储实体共用
export type PostCronResponse = ApiOk<CronJob>;
export type GetCronResponse = ApiOk<{ jobs: CronJob[] }>;
export interface PatchCronReq {
	field: string;
	value: unknown;
}

// ─── 2.9 /skills ────────────────────────────────────────────────────────
export interface SkillInfo {
	name: string;
	display_name?: string;
	description?: string;
	source: string;
}
export interface ProjectSkills {
	project: string;
	agent_type: string;
	dirs: string[];
	skills: SkillInfo[];
}
export interface GetSkillsResponse extends ApiOk<{ projects: ProjectSkills[] }> {}

// ─── 2.10 /bridge/adapters ───────────────────────────────────────────────
export interface GetBridgeAdaptersResponse
	extends ApiOk<{
		adapters: Array<{
			platform: string;
			project: string;
			capabilities: string[];
		}>;
	}> {}

// ─── 2.11 /providers (global) ────────────────────────────────────────────
export interface GlobalModelEntry {
	model: string;
	alias?: string;
}
export interface GlobalCodexConfig {
	wire_api?: string;
	http_headers?: Record<string, string>;
}
export interface GlobalProviderInfo {
	name: string;
	api_key?: string;
	base_url?: string;
	model?: string;
	thinking?: string;
	env?: Record<string, string>;
	agent_types?: string[];
	models?: GlobalModelEntry[];
	endpoints?: Record<string, string>;
	agent_models?: Record<string, string>;
	agent_model_lists?: Record<string, GlobalModelEntry[]>;
	codex?: GlobalCodexConfig;
}
export interface CCSwitchProviderInfo {
	name: string;
	app_type: 'claude' | 'codex' | string;
	api_key?: string;
	base_url?: string;
	model?: string;
	is_current: boolean;
}
export interface GetCCSwitchProvidersResponse
	extends ApiOk<{
		providers: CCSwitchProviderInfo[];
		available: boolean;
		error?: string;
	}> {}
export interface PostCCSwitchImportReq {
	names: string[];
}
export interface PostCCSwitchImportResponse
	extends ApiOk<{
		imported: string[];
		skipped: string[];
	}> {}

// ─── 2.12 /setup/{platform} ─────────────────────────────────────────────
export type SetupBeginResponse = ApiOk<{ instruction?: string }>;
export type SetupSaveResponse = ApiOk<{ saved: boolean }>;

// ═══════════════════════════════════════════════════════════════════════════
// 3. Unix-socket API (/send, /cron/*, /timer/*, /relay/*, /sessions)
//    响应是原始 JSON（非 ApiResponse 封装）
// ═══════════════════════════════════════════════════════════════════════════

export interface ImageAttachment {
	mime_type: string;
	data: string;
	file_name?: string;
}
export interface FileAttachment {
	mime_type: string;
	data: string;
	file_name: string;
}

export interface SendRequest {
	project: string;
	session_key: string;
	message: string;
	work_dir?: string;
	cwd?: string;
	tts_text?: string;
	images?: ImageAttachment[];
	files?: FileAttachment[];
	audios?: FileAttachment[];
	videos?: FileAttachment[];
	at_users?: string[];
	at_all?: boolean;
}
export type SendResponse = RawOk;

export interface ListSessionItem {
	project: string;
	session_key: string;
	platform: string;
}
export type ListSessionsResponse = ListSessionItem[];

// ─── 3.2 Timer ───────────────────────────────────────────────────────────
export interface TimerJob {
	id: string;
	project: string;
	session_key: string;
	scheduled_at: string;
	prompt: string;
	exec?: string;
	work_dir?: string;
	description: string;
	silent?: boolean;
	mute?: boolean;
	session_mode?: CronSessionMode;
	mode?: CronMode;
	timeout_mins?: number;
	created_at: string;
	fired: boolean;
	fired_at?: string;
	last_error?: string;
}

export interface TimerAddRequest {
	project?: string;
	session_key?: string;
	/** "2h" | "30m" | "1h30m" | "2026-05-15T14:00" | "2026-05-15 15:04" */
	delay: string;
	prompt?: string;
	exec?: string;
	work_dir?: string;
	description?: string;
	silent?: boolean;
	mute?: boolean;
	session_mode?: CronSessionMode;
	mode?: CronMode;
	timeout_mins?: number;
}

// ─── 3.3 Relay ───────────────────────────────────────────────────────────
export interface RelayBinding {
	platform: string;
	chat_id: string;
	bots: Record<string /* project name */, string /* display name */>;
}
export interface RelayRequest {
	from: string; // source project
	to: string; // target project
	session_key: string;
	message: string;
}
export interface RelayResponse {
	response: string;
}

export type RelayVisibility = 'full' | 'summary' | 'none';

// ═══════════════════════════════════════════════════════════════════════════
// 4. Webhook (/hook)
// ═══════════════════════════════════════════════════════════════════════════

export interface WebhookRequest {
	event?: string;
	project?: string;
	session_key: string;
	prompt?: string;
	exec?: string;
	work_dir?: string;
	silent?: boolean;
	payload?: unknown;
}
export type WebhookResponse = RawAccepted;
