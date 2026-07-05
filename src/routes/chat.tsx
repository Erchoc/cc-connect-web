import { getToken } from '@/api';
import { ChatWorkspace } from '@/features/chat';
import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/chat')({
	beforeLoad: () => {
		if (!getToken()) throw redirect({ to: '/login' });
	},
	component: ChatWorkspace,
});
