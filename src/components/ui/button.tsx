import { cn } from '@/lib/cn';
import { type VariantProps, cva } from 'class-variance-authority';
import * as React from 'react';

const buttonVariants = cva(
	'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 disabled:pointer-events-none',
	{
		variants: {
			variant: {
				default: 'bg-accent text-bg hover:opacity-90',
				accent: 'bg-accent text-bg hover:opacity-90',
				secondary: 'bg-bg-soft text-fg hover:bg-bg-card border border-border',
				ghost: 'text-fg-soft hover:text-fg hover:bg-bg-card',
				outline: 'border border-border bg-transparent text-fg hover:bg-bg-soft',
				destructive: 'bg-red text-white hover:opacity-90',
				link: 'text-accent underline-offset-4 hover:underline',
			},
			size: {
				default: 'h-9 px-4 py-2',
				sm: 'h-8 px-3 text-xs',
				lg: 'h-11 px-6 text-base',
				icon: 'h-9 w-9',
			},
		},
		defaultVariants: { variant: 'default', size: 'default' },
	},
);

export interface ButtonProps
	extends React.ButtonHTMLAttributes<HTMLButtonElement>,
		VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
	({ className, variant, size, ...props }, ref) => (
		<button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
	),
);
Button.displayName = 'Button';

export { buttonVariants };
