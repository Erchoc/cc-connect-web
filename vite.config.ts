import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';

// https://vite.dev/config/
export default defineConfig({
	plugins: [
		tanstackRouter({ target: 'react', autoCodeSplitting: true }),
		tsconfigPaths(),
		react(),
		tailwindcss(),
	],
	resolve: {
		alias: {
			'@': '/src',
		},
	},
	server: {
		port: 5180,
		proxy: {
			// dev: 前端 /api/* 走 vite proxy 到 cc-connect Management
			'/api': {
				target: 'http://localhost:9820',
				changeOrigin: true,
				rewrite: (p) => p.replace(/^\/api/, '/api/v1'),
			},
			// dev: 相对路径 Bridge WebSocket 走 vite proxy；/bridge 页面留给前端路由
			'/bridge/ws': {
				target: 'http://localhost:9810',
				changeOrigin: true,
				ws: true,
			},
			'/bridge/sessions': {
				target: 'http://localhost:9810',
				changeOrigin: true,
				rewrite: (p) => p.replace(/^\/bridge/, ''),
			},
		},
	},
});
