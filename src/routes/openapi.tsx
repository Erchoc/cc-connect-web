import { getToken } from '@/api';
import { OpenApiPage } from '@/features/openapi';
import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/openapi')({
	beforeLoad: () => {
		if (!getToken()) throw redirect({ to: '/login' });
	},
	component: OpenApiPage,
});
