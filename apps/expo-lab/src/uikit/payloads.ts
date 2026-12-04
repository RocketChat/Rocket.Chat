import type * as UiKit from '@rocket.chat/ui-kit';

// Invented message-surface payloads in the shapes of docs/features/uikit/reference.md and the apps/uikit-playground samples
const appId = 'sample-app';
const logo = 'https://open.rocket.chat/images/logo/android-chrome-192x192.png';
const plain = (text: string) => ({ type: 'plain_text', text }) as const;
const mrkdwn = (text: string) => ({ type: 'mrkdwn', text }) as const;
const button = (actionId: string, text: string, style?: 'primary' | 'danger' | 'warning' | 'success', extra?: { secondary?: boolean }) =>
	({ type: 'button', appId, blockId: 'b', actionId, text: plain(text), ...(style && { style }), ...extra }) as const;

export type SamplePayload = { name: string; blocks: readonly UiKit.Block[] };

export const samplePayloads: SamplePayload[] = [
	{
		name: 'section: mrkdwn + fields',
		blocks: [
			{
				type: 'section',
				appId,
				blockId: 's1',
				text: mrkdwn('*Deploy finished* for `web-client` with _no warnings_. See [the run](https://rocket.chat).'),
				fields: [mrkdwn('*Status*\nSucceeded'), mrkdwn('*Duration*\n4m 12s'), mrkdwn('*Branch*\n`release/9.0`'), plain('Plain field')],
			},
		],
	},
	{
		name: 'section: button accessory',
		blocks: [
			{
				type: 'section',
				appId,
				blockId: 's2',
				text: mrkdwn('Approve the *staging* rollout?'),
				accessory: button('approve', 'Approve', 'primary'),
			},
		],
	},
	{
		name: 'section: image accessory',
		blocks: [
			{
				type: 'section',
				appId,
				blockId: 's3',
				text: mrkdwn('Section with an image accessory'),
				accessory: { type: 'image', imageUrl: logo, altText: 'Logo' },
			},
		],
	},
	{
		name: 'actions: primary / default / danger / outlined',
		blocks: [
			{
				type: 'actions',
				appId,
				blockId: 'a1',
				elements: [
					button('ok', 'Ship it', 'primary'),
					button('later', 'Later'),
					button('drop', 'Discard', 'danger'),
					button('warn', 'Careful', 'warning', { secondary: true }),
					button('good', 'Good', 'success'),
				],
			},
		],
	},
	{
		name: 'context: image + text',
		blocks: [
			{
				type: 'context',
				appId,
				blockId: 'c1',
				elements: [{ type: 'image', imageUrl: logo, altText: 'Logo' }, mrkdwn('Posted by *Build bot* · 2 minutes ago')],
			},
		],
	},
	{
		name: 'image block',
		blocks: [{ type: 'image', appId, blockId: 'i1', imageUrl: logo, altText: 'Rocket.Chat logo', title: plain('Rocket.Chat logo') }],
	},
	{
		name: 'divider + header',
		blocks: [
			{ type: 'header', appId, blockId: 'h1', text: plain('Release checklist') },
			{ type: 'divider', appId, blockId: 'd1' },
			{ type: 'markdown', appId, blockId: 'm1', text: '- [x] tests\n- [ ] changelog\n\n> keep it short' },
		],
	},
	{
		name: 'callout + alert',
		blocks: [
			{
				type: 'callout',
				appId,
				blockId: 'co1',
				variant: 'warning',
				title: plain('Heads up'),
				text: mrkdwn('The *cache* will be cleared at 18:00.'),
				accessory: button('ack', 'Got it'),
			},
			{ type: 'alert', appId, blockId: 'al1', level: 'error', text: plain('Could not reach the build server') },
			{ type: 'alert', appId, blockId: 'al2', level: 'success', text: mrkdwn('All **checks** passed') },
		],
	},
	{
		name: 'table',
		blocks: [
			{
				type: 'table',
				appId,
				blockId: 'tbl1',
				rows: [
					[plain('Service'), plain('Status'), plain('Uptime')],
					[{ type: 'raw_text', text: 'Web' }, plain('Healthy'), plain('99.9%')],
					[{ type: 'raw_text', text: 'API' }, plain('Healthy'), plain('99.7%')],
					[{ type: 'raw_text', text: 'Workers' }, plain('Degraded'), plain('95.2%')],
				],
				column_settings: [{ align: 'left' }, { align: 'center' }, { align: 'right' }],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'input: text fields',
		blocks: [
			{
				type: 'input',
				appId,
				blockId: 'in1',
				label: plain('Your name'),
				element: { type: 'plain_text_input', appId, blockId: 'in1', actionId: 'name', placeholder: plain('Enter your name') },
				hint: plain('As it appears on your badge'),
			},
			{
				type: 'input',
				appId,
				blockId: 'in2',
				label: plain('Description'),
				element: {
					type: 'plain_text_input',
					appId,
					blockId: 'in2',
					actionId: 'desc',
					placeholder: plain('Tell us about yourself'),
					multiline: true,
				},
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'unsupported blocks and elements',
		blocks: [
			{
				type: 'input',
				appId,
				blockId: 'in1',
				label: plain('Name'),
				element: { type: 'plain_text_input', appId, blockId: 'in1', actionId: 'name' },
			},
			{
				type: 'actions',
				appId,
				blockId: 'a2',
				elements: [
					button('go', 'Go', 'primary'),
					{
						type: 'static_select',
						appId,
						blockId: 'a2',
						actionId: 'pick',
						placeholder: plain('Pick'),
						options: [{ text: plain('One'), value: '1' }],
					},
				],
			},
			{ type: 'unknown_future_block', appId, blockId: 'u1' },
		] as unknown as UiKit.Block[],
	},
	{
		name: 'carousel',
		blocks: [
			{
				type: 'carousel',
				appId,
				blockId: 'car1',
				elements: [
					{
						type: 'card',
						title: plain('Rocket.Chat'),
						subtitle: plain('Open source team chat'),
						body: plain('The leading open source team chat software solution.'),
						hero_image: { image_url: logo, alt_text: 'RC logo' },
						actions: [button('visit', 'Visit', 'primary')],
					},
					{
						type: 'card',
						title: plain('Marketplace'),
						subtitle: plain('Apps and integrations'),
						body: plain('Extend your workspace with apps from our marketplace.'),
						icon: { image_url: logo, alt_text: 'icon' },
						actions: [button('browse', 'Browse')],
					},
					{
						type: 'card',
						title: plain('Community'),
						body: plain('Join 12M+ users across 150+ countries.'),
						actions: [button('join', 'Join', 'primary'), button('docs', 'Docs')],
					},
				],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'video block',
		blocks: [
			{
				type: 'video',
				appId,
				blockId: 'v1',
				video_url: 'https://www.youtube.com/embed/aqz-KE-bpKQ',
				thumbnail_url: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
				alt_text: 'Big Buck Bunny, an animated short film',
				title: plain('Big Buck Bunny'),
				title_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
				description: plain('An open movie by the Blender Foundation.'),
				provider_name: 'YouTube',
				author_name: 'Blender',
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'task card',
		blocks: [
			{
				type: 'task_card',
				task_id: 'search',
				title: 'Searching the documentation',
				status: 'complete',
				details: {
					type: 'rich_text',
					elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text: 'Look for the data retention policy' }] }],
				},
				output: {
					type: 'rich_text',
					elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text: 'Found two pages that describe it' }] }],
				},
				sources: [
					{ type: 'url', url: 'https://docs.rocket.chat', text: 'Rocket.Chat docs' },
					{ type: 'url', url: 'https://rocket.chat', text: 'rocket.chat' },
				],
			},
			{
				type: 'task_card',
				task_id: 'migrate',
				title: 'Running database migrations',
				status: 'in_progress',
			},
			{
				type: 'task_card',
				task_id: 'smoke',
				title: 'Smoke tests',
				status: 'error',
				output: {
					type: 'rich_text',
					elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text: 'Login check timed out' }] }],
				},
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'container (collapsible)',
		blocks: [
			{
				type: 'container',
				appId,
				blockId: 'cnt1',
				title: plain('Build Summary'),
				subtitle: plain('CI pipeline results'),
				icon: { image_url: logo, alt_text: 'RC' },
				is_collapsible: true,
				child_blocks: [
					{ type: 'section', appId, blockId: 'cnt-s1', text: mrkdwn('*Status*: All checks passed') },
					{ type: 'divider', appId, blockId: 'cnt-d1' },
					{ type: 'context', appId, blockId: 'cnt-c1', elements: [mrkdwn('Finished at 14:32 · 3m 45s')] },
				],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'plan (multi-step tasks)',
		blocks: [
			{
				type: 'plan',
				appId,
				blockId: 'plan1',
				title: 'Deployment checklist',
				tasks: [
					{
						task_id: 'build',
						title: 'Built the container image',
						status: 'complete',
						output: {
							type: 'rich_text',
							elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text: 'Image tagged v2.4.1' }] }],
						},
					},
					{ task_id: 'migrate', title: 'Running database migrations', status: 'in_progress' },
					{ task_id: 'rollout', title: 'Rolling out to production', status: 'pending' },
					{
						task_id: 'smoke',
						title: 'Smoke tests',
						status: 'error',
						output: {
							type: 'rich_text',
							elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text: 'Login check timed out' }] }],
						},
					},
				],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'toggle switch + checkbox + radio',
		blocks: [
			{
				type: 'section',
				appId,
				blockId: 'ts1',
				text: mrkdwn('*Notifications*'),
				accessory: {
					type: 'toggle_switch',
					appId,
					blockId: 'ts1',
					actionId: 'notifs',
					options: [
						{ text: plain('Desktop'), value: 'desktop' },
						{ text: plain('Mobile'), value: 'mobile' },
						{ text: plain('Email'), value: 'email' },
					],
					initialOptions: [{ text: plain('Desktop'), value: 'desktop' }],
				},
			},
			{
				type: 'actions',
				appId,
				blockId: 'cb1',
				elements: [
					{
						type: 'checkbox',
						appId,
						blockId: 'cb1',
						actionId: 'langs',
						options: [
							{ text: plain('TypeScript'), value: 'ts' },
							{ text: plain('Rust'), value: 'rs' },
							{ text: plain('Go'), value: 'go' },
						],
						initialOptions: [{ text: plain('TypeScript'), value: 'ts' }],
					},
				],
			},
			{
				type: 'actions',
				appId,
				blockId: 'rb1',
				elements: [
					{
						type: 'radio_button',
						appId,
						blockId: 'rb1',
						actionId: 'priority',
						options: [
							{ text: plain('Low'), value: 'low' },
							{ text: plain('Medium'), value: 'medium' },
							{ text: plain('High'), value: 'high' },
						],
						initialOption: { text: plain('Medium'), value: 'medium' },
					},
				],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'linear scale',
		blocks: [
			{
				type: 'actions',
				appId,
				blockId: 'ls1',
				elements: [
					{
						type: 'linear_scale',
						appId,
						blockId: 'ls1',
						actionId: 'rating',
						minValue: 1,
						maxValue: 5,
						initialValue: 3,
						preLabel: plain('Bad'),
						postLabel: plain('Great'),
					},
				],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'static select + multi select',
		blocks: [
			{
				type: 'actions',
				appId,
				blockId: 'sel1',
				elements: [
					{
						type: 'static_select',
						appId,
						blockId: 'sel1',
						actionId: 'region',
						placeholder: plain('Select region'),
						options: [
							{ text: plain('US East'), value: 'us-east' },
							{ text: plain('US West'), value: 'us-west' },
							{ text: plain('EU'), value: 'eu' },
							{ text: plain('Asia Pacific'), value: 'apac' },
						],
					},
				],
			},
			{
				type: 'actions',
				appId,
				blockId: 'msel1',
				elements: [
					{
						type: 'multi_static_select',
						appId,
						blockId: 'msel1',
						actionId: 'tags',
						placeholder: plain('Select tags'),
						options: [
							{ text: plain('Bug'), value: 'bug' },
							{ text: plain('Feature'), value: 'feature' },
							{ text: plain('Enhancement'), value: 'enhancement' },
							{ text: plain('Documentation'), value: 'docs' },
						],
					},
				],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'datepicker + timepicker',
		blocks: [
			{
				type: 'actions',
				appId,
				blockId: 'dp1',
				elements: [
					{ type: 'datepicker', appId, blockId: 'dp1', actionId: 'date', placeholder: plain('Pick a date') },
					{ type: 'time_picker', appId, blockId: 'dp1', actionId: 'time', placeholder: plain('Pick a time') },
				],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'icon + icon button + feedback',
		blocks: [
			{
				type: 'context',
				appId,
				blockId: 'ico1',
				elements: [{ type: 'icon', name: 'info-circled', variant: 'secondary' }, mrkdwn('This message was delivered successfully')],
			},
			{
				type: 'actions',
				appId,
				blockId: 'fb1',
				elements: [{ type: 'feedback_buttons', appId, blockId: 'fb1', actionId: 'feedback' }],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'preview block',
		blocks: [
			{
				type: 'preview',
				appId,
				blockId: 'prev1',
				externalUrl: 'https://rocket.chat',
				title: [plain('Rocket.Chat - Communications Platform')],
				description: [plain('The leading open-source communications platform for organizations with high standards of data protection.')],
				thumb: { url: logo },
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'layout grid',
		blocks: [
			{
				type: 'layout',
				appId,
				blockId: 'lay1',
				label: 'Service Health',
				is_label_visible: true,
				grid_lines: 'rows',
				rows: [
					{
						items: [
							{ block: { type: 'section', appId, blockId: 'g1', text: mrkdwn('*API*\nHealthy') }, width: 'standard' },
							{ block: { type: 'section', appId, blockId: 'g2', text: mrkdwn('*DB*\nHealthy') }, width: 'standard' },
							{ block: { type: 'section', appId, blockId: 'g3', text: mrkdwn('*Cache*\nDegraded') }, width: 'standard' },
						],
					},
					{
						items: [
							{ block: { type: 'section', appId, blockId: 'g4', text: mrkdwn('*Workers*\n12 running') }, width: 'wide' },
							{ block: { type: 'section', appId, blockId: 'g5', text: mrkdwn('*Queue*\n0 pending') }, width: 'narrow' },
						],
					},
				],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'data table',
		blocks: [
			{
				type: 'data_table',
				appId,
				blockId: 'dt1',
				title: 'Monthly metrics',
				rows: [
					[
						{ type: 'raw_text', text: 'Metric' },
						{ type: 'raw_text', text: 'Oct' },
						{ type: 'raw_text', text: 'Nov' },
						{ type: 'raw_text', text: 'Dec' },
					],
					[
						{ type: 'raw_text', text: 'Active Users' },
						{ type: 'raw_number', value: 12400 },
						{ type: 'raw_number', value: 13100 },
						{ type: 'raw_number', value: 14800 },
					],
					[
						{ type: 'raw_text', text: 'Messages' },
						{ type: 'raw_number', value: 452000 },
						{ type: 'raw_number', value: 489000 },
						{ type: 'raw_number', value: 521000 },
					],
					[
						{ type: 'raw_text', text: 'File uploads' },
						{ type: 'raw_number', value: 8100 },
						{ type: 'raw_number', value: 9300 },
						{ type: 'raw_number', value: 10200 },
					],
				],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'data visualization: pie',
		blocks: [
			{
				type: 'data_visualization',
				title: 'Channel usage share',
				chart: {
					type: 'pie',
					segments: [
						{ label: 'General', value: 45 },
						{ label: 'Engineering', value: 28 },
						{ label: 'Support', value: 18 },
						{ label: 'Other', value: 9 },
					],
				},
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'data visualization: bar',
		blocks: [
			{
				type: 'data_visualization',
				title: 'Messages per day',
				chart: {
					type: 'bar',
					series: [
						{
							name: 'Public',
							data: [
								{ label: 'Mon', value: 320 },
								{ label: 'Tue', value: 410 },
								{ label: 'Wed', value: 380 },
								{ label: 'Thu', value: 450 },
								{ label: 'Fri', value: 290 },
							],
						},
						{
							name: 'Private',
							data: [
								{ label: 'Mon', value: 180 },
								{ label: 'Tue', value: 210 },
								{ label: 'Wed', value: 190 },
								{ label: 'Thu', value: 240 },
								{ label: 'Fri', value: 160 },
							],
						},
					],
					axis_config: { categories: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], x_label: 'Day', y_label: 'Messages' },
				},
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'server selects (stubs)',
		blocks: [
			{
				type: 'actions',
				appId,
				blockId: 'ss1',
				elements: [
					{ type: 'users_select', appId, blockId: 'ss1', actionId: 'user', placeholder: plain('Select a user') },
					{ type: 'channels_select', appId, blockId: 'ss1', actionId: 'chan', placeholder: plain('Select a channel') },
					{ type: 'conversations_select', appId, blockId: 'ss1', actionId: 'conv', placeholder: plain('Select a conversation') },
				],
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'file input (stub)',
		blocks: [
			{
				type: 'input',
				appId,
				blockId: 'fi1',
				label: plain('Attachment'),
				element: { type: 'file_input', appId, blockId: 'fi1', actionId: 'file', placeholder: plain('Upload a file') },
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'video conference (stub)',
		blocks: [
			{
				type: 'video_conf',
				appId: 'videoconf-core',
				blockId: 'vc1',
				callId: 'sample-call-id-abc123',
			},
		] as unknown as UiKit.Block[],
	},
	{
		name: 'malformed (must not throw)',
		blocks: [
			null,
			'text',
			{ type: 'section', blockId: 'x1' },
			{ type: 'actions', appId, blockId: 'x2', elements: [null, { type: 'button' }, 42] },
			{ type: 'image', appId, blockId: 'x3', imageUrl: 'javascript:alert(1)', altText: 'bad scheme' },
			{ type: 'context', appId, blockId: 'x4', elements: 'not an array' },
			{ type: 'section', appId, blockId: 'x5', text: { type: 'mrkdwn', text: 42 }, fields: 'nope' },
		] as unknown as UiKit.Block[],
	},
];
