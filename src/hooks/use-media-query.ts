/**
 * 响应式断点 hook
 *  - useMediaQuery('(min-width: 1024px)') → boolean
 */
import { useEffect, useState } from 'react';

export function useMediaQuery(query: string): boolean {
	const [matches, setMatches] = useState(() => {
		if (typeof window === 'undefined') return false;
		return window.matchMedia(query).matches;
	});

	useEffect(() => {
		if (typeof window === 'undefined') return;
		const mq = window.matchMedia(query);
		setMatches(mq.matches);
		const handler = (e: MediaQueryListEvent) => setMatches(e.matches);
		mq.addEventListener('change', handler);
		return () => mq.removeEventListener('change', handler);
	}, [query]);

	return matches;
}

export const BREAKPOINTS = {
	sm: '(min-width: 640px)',
	md: '(min-width: 768px)',
	lg: '(min-width: 1024px)',
	xl: '(min-width: 1280px)',
	'2xl': '(min-width: 1536px)',
} as const;

/** Returns 'mobile' | 'tablet' | 'desktop' */
export function useViewportTier(): 'mobile' | 'tablet' | 'desktop' {
	const isDesktop = useMediaQuery(BREAKPOINTS.lg);
	const isTablet = useMediaQuery(BREAKPOINTS.md);
	if (isDesktop) return 'desktop';
	if (isTablet) return 'tablet';
	return 'mobile';
}
