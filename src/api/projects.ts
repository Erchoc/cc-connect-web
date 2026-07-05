import { apiFetch } from './http';
import type {
	GetProjectSessionsResponse,
	GetProjectsResponse,
	GetSessionDetailResponse,
	PostSessionSwitchReq,
	PostSessionSwitchResponse,
} from './protocol';

function projectPath(project: string, suffix = '') {
	return `/projects/${encodeURIComponent(project)}${suffix}`;
}

export async function getProjects() {
	return apiFetch<GetProjectsResponse['data']>('/projects');
}

export async function getProjectSessions(project: string) {
	return apiFetch<GetProjectSessionsResponse['data']>(projectPath(project, '/sessions'));
}

export async function getSessionDetail(project: string, sessionId: string, historyLimit = 80) {
	const query = `?history_limit=${historyLimit}`;
	return apiFetch<GetSessionDetailResponse['data']>(
		projectPath(project, `/sessions/${encodeURIComponent(sessionId)}${query}`),
	);
}

export async function switchSession(project: string, body: PostSessionSwitchReq) {
	return apiFetch<PostSessionSwitchResponse['data']>(projectPath(project, '/sessions/switch'), {
		method: 'POST',
		body,
	});
}
