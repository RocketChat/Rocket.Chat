import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';
import { expect } from 'storybook/test';

import CodeSnippet from './CodeSnippet';

export default {
	title: 'Data Display/CodeSnippet',
	component: CodeSnippet,
	parameters: {
		docs: {
			description: {
				component:
					'A specific code style developed for easy copy and sharing.\n\n' +
					'**Rules**\n' +
					'- Use when the platform needs to make server settings available to users in code form (easy copy/paste).\n' +
					'- Note: the design system also documents an interactive "Code block" variant (with a reload button and expand/collapse controls) — this component currently only implements static display + a copy button, not those interactive features.',
			},
		},
	},
	argTypes: {
		children: {
			control: 'text',
			description: 'Code or command text to display; renders a loading skeleton when empty.',
			table: { category: 'Content' },
		},
		buttonText: {
			control: 'text',
			description: 'Label for the copy button. Defaults to `Copy`.',
			table: { category: 'Content', defaultValue: { summary: 'Copy' } },
		},
		buttonDisabled: {
			control: 'boolean',
			description: 'Disables the copy button.',
			table: { category: 'State' },
		},
		onClick: {
			control: false,
			description: 'Called when the copy button is clicked; the button is only rendered when this is provided.',
			table: { category: 'Events' },
		},
	},
} satisfies Meta<typeof CodeSnippet>;

type Story = StoryObj<typeof CodeSnippet>;

export const Default: Story = {
	args: {
		children: 'curl -L https://go.rocket.chat/i/docker-compose.yml -O',
	},
};

export const CopyButton: Story = {
	args: {
		children: 'curl -L https://go.rocket.chat/i/docker-compose.yml -O',
		onClick: action('click'),
	},
};

export const CustomButtonName: Story = {
	args: {
		children: 'curl -L https://go.rocket.chat/i/docker-compose.yml -O',
		onClick: action('click'),
		buttonText: 'Custom name',
	},
};

export const LoadingCode: Story = {
	args: {
		children: '',
		onClick: action('click'),
	},
};

export const DisabledButton: Story = {
	args: {
		children: 'curl -L https://go.rocket.chat/i/docker-compose.yml -O',
		onClick: action('click'),
		buttonText: 'Disabled Button',
		buttonDisabled: true,
	},
};

export const Indented: Story = {
	args: {
		children: 'services:\n  chat:\n    image: example/rocket.chat',
	},
	play: async ({ canvas }) => {
		const code = canvas.getByRole('code');
		await expect(getComputedStyle(code).whiteSpace).toBe('pre-wrap');
	},
};
