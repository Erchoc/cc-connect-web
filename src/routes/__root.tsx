import { RootLayout, type RouterContext } from '@/app/root-layout';
import { createRootRouteWithContext } from '@tanstack/react-router';

export const Route = createRootRouteWithContext<RouterContext>()({
	component: RootLayout,
});
