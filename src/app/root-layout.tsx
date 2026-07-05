import { ThemeToggle } from '@/components/theme-toggle';
import type { QueryClient } from '@tanstack/react-query';
import { Link, Outlet } from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/router-devtools';
import { useEffect } from 'react';

export interface RouterContext {
	queryClient: QueryClient;
}

export function RootLayout() {
	useEffect(() => {
		const t = localStorage.getItem('cc-theme');
		document.documentElement.setAttribute('data-theme', t ?? 'light');
	}, []);

	return (
		<div className="min-h-screen bg-bg text-fg">
			<header className="app-header sticky top-0 z-50 border-b border-border bg-bg/88 backdrop-blur-xl">
				<div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-3 sm:px-5">
					<Link to="/" className="flex min-w-0 items-center gap-2 font-semibold">
						<span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent text-bg font-mono text-sm">
							cc
						</span>
						<span className="truncate text-fg">cc-connect-web</span>
					</Link>
					<nav className="ml-1 flex items-center gap-1 overflow-x-auto text-sm sm:ml-4">
						<Link
							to="/chat"
							className="rounded-md px-3 py-1.5 text-fg-soft transition hover:bg-bg-card hover:text-fg"
							activeProps={{ className: 'text-fg bg-bg-card shadow-sm' }}
						>
							对话
						</Link>
						<Link
							to="/openapi"
							className="rounded-md px-3 py-1.5 text-fg-soft transition hover:bg-bg-card hover:text-fg"
							activeProps={{ className: 'text-fg bg-bg-card shadow-sm' }}
						>
							OpenAPI
						</Link>
					</nav>
					<div className="ml-auto">
						<ThemeToggle />
					</div>
				</div>
			</header>
			<main className="app-main mx-auto max-w-[1440px] px-3 py-4 sm:px-5 sm:py-6">
				<Outlet />
			</main>
			{import.meta.env.DEV ? <TanStackRouterDevtools position="bottom-right" /> : null}
		</div>
	);
}
