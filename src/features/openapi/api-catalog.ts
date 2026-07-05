export type ApiMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' | 'WS';
export type ApiStatus = 'wired' | 'pending';
export type ApiScope = 'Management' | 'Bridge' | 'Unix Socket' | 'Webhook';

export interface ApiEndpoint {
	id: string;
	method: ApiMethod;
	path: string;
	scope: ApiScope;
	basePath: string;
	status: ApiStatus;
	source: string;
	caller: string;
	summary: string;
	response: string;
	pathParams?: ApiParam[];
	queryParams?: ApiParam[];
	defaultBody?: string;
}

export interface ApiParam {
	name: string;
	label: string;
	placeholder?: string;
	defaultValue?: string;
	required?: boolean;
}

const projectParam: ApiParam = {
	name: 'project',
	label: 'project',
	placeholder: '项目名',
	required: true,
};

const sessionIdParam: ApiParam = {
	name: 'sessionId',
	label: 'sessionId',
	placeholder: '会话 ID',
	required: true,
};

const jobIdParam: ApiParam = {
	name: 'id',
	label: 'id',
	placeholder: '任务 ID',
	required: true,
};

const providerParam: ApiParam = {
	name: 'provider',
	label: 'provider',
	placeholder: 'provider 名称',
	required: true,
};

const platformParam: ApiParam = {
	name: 'platform',
	label: 'platform',
	placeholder: 'weixin / feishu',
	required: true,
};

function wired(endpoint: Omit<ApiEndpoint, 'basePath' | 'scope' | 'status'>): ApiEndpoint {
	return {
		...endpoint,
		scope: 'Management',
		basePath: '/api',
		status: 'wired',
	};
}

function pending(
	scope: ApiScope,
	endpoint: Omit<ApiEndpoint, 'basePath' | 'scope' | 'status' | 'source' | 'caller'> & {
		basePath?: string;
	},
): ApiEndpoint {
	return {
		...endpoint,
		scope,
		basePath:
			endpoint.basePath ??
			(scope === 'Management'
				? '/api'
				: scope === 'Bridge'
					? '/bridge'
					: scope === 'Webhook'
						? '/hook'
						: 'unix-socket'),
		status: 'pending',
		source: 'src/api/protocol.ts',
		caller: '未接入前端 wrapper',
	};
}

export const apiEndpoints: ApiEndpoint[] = [
	wired({
		id: 'get-status',
		method: 'GET',
		path: '/status',
		source: 'src/api/status.ts',
		caller: 'getStatus()',
		summary: '读取 cc-connect 运行状态、Bridge token、平台连接状态。',
		response: "GetStatusResponse['data']",
	}),
	pending('Management', {
		id: 'get-agents',
		method: 'GET',
		path: '/agents',
		summary: '读取已注册 agents 与 platforms。',
		response: "GetAgentsResponse['data']",
	}),
	pending('Management', {
		id: 'restart',
		method: 'POST',
		path: '/restart',
		summary: '触发 cc-connect 重启。',
		response: "RestartResponse['data']",
	}),
	pending('Management', {
		id: 'reload',
		method: 'POST',
		path: '/reload',
		summary: '重新加载配置。',
		response: "ReloadResponse['data']",
	}),
	pending('Management', {
		id: 'get-config',
		method: 'GET',
		path: '/config',
		summary: '读取原始 TOML 配置文本。',
		response: 'text/plain',
	}),
	pending('Management', {
		id: 'get-settings',
		method: 'GET',
		path: '/settings',
		summary: '读取全局设置。',
		response: 'Settings snapshot',
	}),
	pending('Management', {
		id: 'patch-settings',
		method: 'PATCH',
		path: '/settings',
		summary: '更新全局设置。',
		response: 'Settings update result',
		defaultBody: '{}',
	}),

	wired({
		id: 'get-projects',
		method: 'GET',
		path: '/projects',
		source: 'src/api/projects.ts',
		caller: 'getProjects()',
		summary: '读取项目列表，用于选择当前对话 project。',
		response: "GetProjectsResponse['data']",
	}),
	pending('Management', {
		id: 'get-project-detail',
		method: 'GET',
		path: '/projects/{project}',
		summary: '读取项目详情、settings、heartbeat。',
		response: "GetProjectDetailResponse['data']",
		pathParams: [projectParam],
	}),
	pending('Management', {
		id: 'upsert-project',
		method: 'POST',
		path: '/projects/{project}',
		summary: '新增或更新项目配置。',
		response: 'Project mutation result',
		pathParams: [projectParam],
		defaultBody: '{}',
	}),
	pending('Management', {
		id: 'delete-project',
		method: 'DELETE',
		path: '/projects/{project}',
		summary: '删除项目配置。',
		response: "DeleteProjectResponse['data']",
		pathParams: [projectParam],
	}),
	pending('Management', {
		id: 'add-project-platform',
		method: 'POST',
		path: '/projects/{project}/add-platform',
		summary: '给项目追加平台。',
		response: 'Project platform update result',
		pathParams: [projectParam],
		defaultBody: '{\n  "platform": ""\n}',
	}),
	wired({
		id: 'get-project-sessions',
		method: 'GET',
		path: '/projects/{project}/sessions',
		source: 'src/api/projects.ts',
		caller: 'getProjectSessions(project)',
		summary: '读取指定项目的会话列表。',
		response: "GetProjectSessionsResponse['data']",
		pathParams: [projectParam],
	}),
	pending('Management', {
		id: 'create-project-session',
		method: 'POST',
		path: '/projects/{project}/sessions',
		summary: '创建项目会话。',
		response: "PostProjectSessionsResponse['data']",
		pathParams: [projectParam],
		defaultBody: '{\n  "session_key": "",\n  "name": ""\n}',
	}),
	wired({
		id: 'get-session-detail',
		method: 'GET',
		path: '/projects/{project}/sessions/{sessionId}',
		source: 'src/api/projects.ts',
		caller: 'getSessionDetail(project, sessionId, historyLimit)',
		summary: '读取指定会话详情和最近消息历史。',
		response: "GetSessionDetailResponse['data']",
		pathParams: [projectParam, sessionIdParam],
		queryParams: [
			{
				name: 'history_limit',
				label: 'history_limit',
				defaultValue: '80',
				placeholder: '80',
			},
		],
	}),
	wired({
		id: 'switch-session',
		method: 'POST',
		path: '/projects/{project}/sessions/switch',
		source: 'src/api/projects.ts',
		caller: 'switchSession(project, body)',
		summary: '切换指定项目的 active session。',
		response: "PostSessionSwitchResponse['data']",
		pathParams: [projectParam],
		defaultBody: JSON.stringify({ session_key: '', session_id: '' }, null, 2),
	}),
	pending('Management', {
		id: 'send-project-message',
		method: 'POST',
		path: '/projects/{project}/send',
		summary: 'Management 发送消息接口；当前 Web 对话已改走 Bridge，故未接入。',
		response: "ProjectSendResponse['data']",
		pathParams: [projectParam],
		defaultBody: '{\n  "session_key": "",\n  "message": ""\n}',
	}),

	pending('Management', {
		id: 'get-project-providers',
		method: 'GET',
		path: '/projects/{project}/providers',
		summary: '读取项目级 providers。',
		response: "GetProvidersResponse['data']",
		pathParams: [projectParam],
	}),
	pending('Management', {
		id: 'create-project-provider',
		method: 'POST',
		path: '/projects/{project}/providers',
		summary: '新增或更新项目级 provider。',
		response: "ProviderActionResponse['data']",
		pathParams: [projectParam],
		defaultBody: '{\n  "name": "",\n  "model": ""\n}',
	}),
	pending('Management', {
		id: 'activate-project-provider',
		method: 'POST',
		path: '/projects/{project}/providers/{provider}/activate',
		summary: '激活项目级 provider。',
		response: "ProviderActionResponse['data']",
		pathParams: [projectParam, providerParam],
	}),
	pending('Management', {
		id: 'get-project-models',
		method: 'GET',
		path: '/projects/{project}/models',
		summary: '读取项目可用模型列表。',
		response: "GetModelsResponse['data']",
		pathParams: [projectParam],
	}),
	pending('Management', {
		id: 'set-project-model',
		method: 'POST',
		path: '/projects/{project}/model',
		summary: '设置项目当前模型。',
		response: "PostModelResponse['data']",
		pathParams: [projectParam],
		defaultBody: '{\n  "model": ""\n}',
	}),
	pending('Management', {
		id: 'get-heartbeat',
		method: 'GET',
		path: '/projects/{project}/heartbeat',
		summary: '读取项目 heartbeat 状态。',
		response: "GetHeartbeatResponse['data']",
		pathParams: [projectParam],
	}),
	pending('Management', {
		id: 'pause-heartbeat',
		method: 'POST',
		path: '/projects/{project}/heartbeat/pause',
		summary: '暂停 heartbeat。',
		response: 'HeartbeatActionResponse',
		pathParams: [projectParam],
	}),
	pending('Management', {
		id: 'resume-heartbeat',
		method: 'POST',
		path: '/projects/{project}/heartbeat/resume',
		summary: '恢复 heartbeat。',
		response: 'HeartbeatActionResponse',
		pathParams: [projectParam],
	}),
	pending('Management', {
		id: 'run-heartbeat',
		method: 'POST',
		path: '/projects/{project}/heartbeat/run',
		summary: '立即运行一次 heartbeat。',
		response: 'HeartbeatActionResponse',
		pathParams: [projectParam],
	}),
	pending('Management', {
		id: 'set-heartbeat-interval',
		method: 'POST',
		path: '/projects/{project}/heartbeat/interval',
		summary: '更新 heartbeat 间隔。',
		response: "PostHeartbeatIntervalResponse['data']",
		pathParams: [projectParam],
		defaultBody: '{\n  "minutes": 30\n}',
	}),
	pending('Management', {
		id: 'get-users',
		method: 'GET',
		path: '/projects/{project}/users',
		summary: '读取项目用户角色配置。',
		response: 'GetUsersResponse',
		pathParams: [projectParam],
	}),
	pending('Management', {
		id: 'patch-users',
		method: 'PATCH',
		path: '/projects/{project}/users',
		summary: '更新项目用户角色配置。',
		response: 'PatchUsersResponse',
		pathParams: [projectParam],
		defaultBody: '{\n  "roles": {}\n}',
	}),

	pending('Management', {
		id: 'get-cron',
		method: 'GET',
		path: '/cron',
		summary: '读取 cron 任务列表。',
		response: 'GetCronResponse',
	}),
	pending('Management', {
		id: 'post-cron',
		method: 'POST',
		path: '/cron',
		summary: '新增 cron 任务。',
		response: 'PostCronResponse',
		defaultBody: '{}',
	}),
	pending('Management', {
		id: 'patch-cron',
		method: 'PATCH',
		path: '/cron/{id}',
		summary: '单字段更新 cron 任务。',
		response: 'PostCronResponse',
		pathParams: [jobIdParam],
		defaultBody: '{\n  "field": "enabled",\n  "value": true\n}',
	}),
	pending('Management', {
		id: 'delete-cron',
		method: 'DELETE',
		path: '/cron/{id}',
		summary: '删除 cron 任务。',
		response: 'ApiOk',
		pathParams: [jobIdParam],
	}),
	pending('Management', {
		id: 'exec-cron',
		method: 'POST',
		path: '/cron/{id}/exec',
		summary: '立即执行 cron 任务。',
		response: 'ApiOk',
		pathParams: [jobIdParam],
	}),
	pending('Management', {
		id: 'get-skills',
		method: 'GET',
		path: '/skills',
		summary: '读取项目 skills。',
		response: "GetSkillsResponse['data']",
	}),
	pending('Management', {
		id: 'get-skill-presets',
		method: 'GET',
		path: '/skills/presets',
		summary: '读取 skills presets。',
		response: 'Skill presets',
	}),
	pending('Management', {
		id: 'get-bridge-adapters',
		method: 'GET',
		path: '/bridge/adapters',
		summary: '读取 Bridge adapters。',
		response: "GetBridgeAdaptersResponse['data']",
	}),

	pending('Management', {
		id: 'get-global-providers',
		method: 'GET',
		path: '/providers',
		summary: '读取全局 providers。',
		response: 'GlobalProviderInfo[]',
	}),
	pending('Management', {
		id: 'post-global-provider',
		method: 'POST',
		path: '/providers',
		summary: '新增全局 provider。',
		response: 'Provider action result',
		defaultBody: '{\n  "name": ""\n}',
	}),
	pending('Management', {
		id: 'put-global-provider',
		method: 'PUT',
		path: '/providers/{provider}',
		summary: '替换全局 provider。',
		response: 'Provider action result',
		pathParams: [providerParam],
		defaultBody: '{}',
	}),
	pending('Management', {
		id: 'patch-global-provider',
		method: 'PATCH',
		path: '/providers/{provider}',
		summary: '局部更新全局 provider。',
		response: 'Provider action result',
		pathParams: [providerParam],
		defaultBody: '{}',
	}),
	pending('Management', {
		id: 'delete-global-provider',
		method: 'DELETE',
		path: '/providers/{provider}',
		summary: '删除全局 provider。',
		response: 'Provider action result',
		pathParams: [providerParam],
	}),
	pending('Management', {
		id: 'get-provider-presets',
		method: 'GET',
		path: '/providers/presets',
		summary: '读取全局 provider presets。',
		response: 'Provider presets',
	}),
	pending('Management', {
		id: 'get-cc-switch-providers',
		method: 'GET',
		path: '/providers/cc-switch',
		summary: '读取 cc-switch providers。',
		response: "GetCCSwitchProvidersResponse['data']",
	}),
	pending('Management', {
		id: 'post-cc-switch-import',
		method: 'POST',
		path: '/providers/cc-switch',
		summary: '从 cc-switch 导入 providers。',
		response: "PostCCSwitchImportResponse['data']",
		defaultBody: '{\n  "names": []\n}',
	}),
	pending('Management', {
		id: 'setup-begin',
		method: 'POST',
		path: '/setup/{platform}/begin',
		summary: '开始平台扫码/初始化引导。',
		response: 'SetupBeginResponse',
		pathParams: [platformParam],
	}),
	pending('Management', {
		id: 'setup-poll',
		method: 'GET',
		path: '/setup/{platform}/poll',
		summary: '轮询平台 setup 状态。',
		response: 'Setup poll response',
		pathParams: [platformParam],
	}),
	pending('Management', {
		id: 'setup-save',
		method: 'POST',
		path: '/setup/{platform}/save',
		summary: '保存平台 setup 结果。',
		response: 'SetupSaveResponse',
		pathParams: [platformParam],
		defaultBody: '{}',
	}),

	pending('Bridge', {
		id: 'bridge-ws',
		method: 'WS',
		path: '/ws',
		summary: 'Bridge WebSocket：register、message、reply_stream、typing 等实时协议。',
		response: 'BridgeToAdapter events',
	}),
	pending('Bridge', {
		id: 'bridge-list-sessions',
		method: 'GET',
		path: '/sessions',
		summary: 'Bridge REST 列出会话。',
		response: 'BridgeListSessionsResponse',
		queryParams: [
			{ name: 'session_key', label: 'session_key', placeholder: 'session key' },
			{ name: 'project', label: 'project', placeholder: '项目名' },
		],
	}),
	pending('Bridge', {
		id: 'bridge-create-session',
		method: 'POST',
		path: '/sessions',
		summary: 'Bridge REST 创建会话。',
		response: 'BridgeCreateSessionResponse',
		defaultBody: '{\n  "session_key": "",\n  "name": "",\n  "project": ""\n}',
	}),
	pending('Bridge', {
		id: 'bridge-session-detail',
		method: 'GET',
		path: '/sessions/{sessionId}',
		summary: 'Bridge REST 读取会话详情。',
		response: 'BridgeSessionDetailResponse',
		pathParams: [sessionIdParam],
		queryParams: [
			{ name: 'session_key', label: 'session_key', placeholder: 'session key' },
			{ name: 'project', label: 'project', placeholder: '项目名' },
			{ name: 'history_limit', label: 'history_limit', defaultValue: '80' },
		],
	}),
	pending('Bridge', {
		id: 'bridge-delete-session',
		method: 'DELETE',
		path: '/sessions/{sessionId}',
		summary: 'Bridge REST 删除会话。',
		response: 'BridgeDeleteSessionResponse',
		pathParams: [sessionIdParam],
	}),
	pending('Bridge', {
		id: 'bridge-switch-session',
		method: 'POST',
		path: '/sessions/switch',
		summary: 'Bridge REST 切换 active session。',
		response: 'BridgeSessionSwitchResponse',
		defaultBody: '{\n  "session_key": "",\n  "target": "",\n  "project": ""\n}',
	}),

	pending('Unix Socket', {
		id: 'unix-send',
		method: 'POST',
		path: '/send',
		summary: 'Unix socket 发送消息。',
		response: 'SendResponse',
		defaultBody: '{\n  "project": "",\n  "session_key": "",\n  "message": ""\n}',
	}),
	pending('Unix Socket', {
		id: 'unix-sessions',
		method: 'GET',
		path: '/sessions',
		summary: 'Unix socket 列出会话。',
		response: 'ListSessionsResponse',
	}),
	...['add', 'list', 'info', 'edit', 'del', 'exec', 'run'].map((action) =>
		pending('Unix Socket', {
			id: `unix-cron-${action}`,
			method: 'POST',
			path: `/cron/${action}`,
			summary: `Unix socket cron ${action}。`,
			response: 'Raw JSON',
			defaultBody: '{}',
		}),
	),
	...['add', 'list', 'info', 'del'].map((action) =>
		pending('Unix Socket', {
			id: `unix-timer-${action}`,
			method: 'POST',
			path: `/timer/${action}`,
			summary: `Unix socket timer ${action}。`,
			response: 'Raw JSON',
			defaultBody: '{}',
		}),
	),
	...['send', 'bind', 'binding'].map((action) =>
		pending('Unix Socket', {
			id: `unix-relay-${action}`,
			method: 'POST',
			path: `/relay/${action}`,
			summary: `Unix socket relay ${action}。`,
			response: action === 'send' ? 'RelayResponse' : 'Raw JSON',
			defaultBody: '{}',
		}),
	),

	pending('Webhook', {
		id: 'webhook-hook',
		method: 'POST',
		path: '/hook',
		basePath: '',
		summary: 'Webhook HTTP 入口，用于 git hook / CI / 外部触发。',
		response: 'WebhookResponse',
		defaultBody: '{\n  "session_key": "",\n  "prompt": ""\n}',
	}),
];
