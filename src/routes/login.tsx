import { ApiError, setToken } from '@/api';
import { getStatus } from '@/api/status';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useMutation } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { AlertCircle, KeyRound, LogIn } from 'lucide-react';
import { useState } from 'react';

export const Route = createFileRoute('/login')({
	component: LoginPage,
});

function LoginPage() {
	const navigate = useNavigate();
	const [token, setLocalToken] = useState('');
	const [error, setError] = useState<string | null>(null);
	const ccBaseUrl = import.meta.env.VITE_CC_BASE_URL ?? '/api';

	const { mutate, isPending } = useMutation<Awaited<ReturnType<typeof getStatus>>, Error, string>({
		mutationFn: async (t: string) => {
			setToken(t);
			try {
				return await getStatus();
			} catch (e) {
				setToken(null);
				throw e;
			}
		},
		onSuccess: () => {
			navigate({ to: '/' });
		},
		onError: (e) => {
			const msg =
				e instanceof ApiError ? `${e.message}${e.status ? ` (${e.status})` : ''}` : e.message;
			setError(msg);
		},
	});

	function onSubmit(e: React.FormEvent) {
		e.preventDefault();
		setError(null);
		if (!token.trim()) return;
		mutate(token.trim());
	}

	return (
		<div className="flex min-h-[calc(100vh-140px)] items-center justify-center px-4">
			<Card className="w-full max-w-md">
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<LogIn className="h-5 w-5 text-accent" /> 登录 cc-connect-web
					</CardTitle>
					<CardDescription>
						需要从 <code>~/.cc-connect/config.toml</code> 的 <code>[management].token</code>{' '}
						取值粘贴。
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form onSubmit={onSubmit} className="space-y-4">
						<div className="space-y-2">
							<label htmlFor="token" className="text-sm font-medium flex items-center gap-2">
								<KeyRound className="h-4 w-4 text-fg-soft" /> Management Token
							</label>
							<Input
								id="token"
								type="password"
								autoComplete="off"
								spellCheck={false}
								value={token}
								onChange={(e) => setLocalToken(e.target.value)}
								placeholder="your-strong-secret"
								required
								disabled={isPending}
								autoFocus
							/>
							<p className="text-xs text-fg-dim">
								当前 Base URL：<code>{ccBaseUrl}</code>（生产期会变成相对路径同源 BFF）
							</p>
						</div>
						{error ? (
							<div className="flex items-start gap-2 rounded-md border border-red/40 bg-red/10 p-3 text-sm">
								<AlertCircle className="mt-0.5 h-4 w-4 text-red flex-shrink-0" />
								<div className="text-red">{error}</div>
							</div>
						) : null}
						<Button type="submit" className="w-full" disabled={isPending || !token.trim()}>
							{isPending ? '验证中…' : '进入控制台'}
						</Button>
					</form>
				</CardContent>
			</Card>
		</div>
	);
}
