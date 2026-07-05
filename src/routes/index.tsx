import { getToken } from '@/api';
import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/')({
	beforeLoad: () => {
		if (!getToken()) throw redirect({ to: '/login' });
		throw redirect({ to: '/chat' });
	},
	component: () => null,
});
