import { cn } from '@/lib/cn';
import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';

function getInitialTheme(): Theme {
	if (typeof window === 'undefined') return 'light';
	const stored = localStorage.getItem('cc-theme') as Theme | null;
	if (stored) return stored;
	return 'light';
}

export function ThemeToggle({ className }: { className?: string }) {
	const [theme, setTheme] = useState<Theme>(getInitialTheme);

	useEffect(() => {
		document.documentElement.setAttribute('data-theme', theme);
		localStorage.setItem('cc-theme', theme);
	}, [theme]);

	return (
		<button
			type="button"
			onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
			aria-label={`切换到 ${theme === 'dark' ? '浅色' : '深色'} 主题`}
			className={cn(
				'inline-flex h-9 w-9 items-center justify-center rounded-md',
				'border border-border bg-bg-card text-fg-soft',
				'hover:bg-bg-soft hover:text-fg transition',
				'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
				className,
			)}
		>
			{theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
		</button>
	);
}
