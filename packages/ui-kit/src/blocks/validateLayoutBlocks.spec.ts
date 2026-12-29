import { validateLayoutBlocks } from './validateLayoutBlocks.js';

const text = (value: string) => ({ type: 'plain_text', text: value });

it('accepts blocks whose elements leave out appId, blockId and actionId', () => {
	expect(
		validateLayoutBlocks([
			{ type: 'section', text: text('hi'), accessory: { type: 'button', text: text('go'), actionId: 'go' } },
			{ type: 'actions', elements: [{ type: 'button', text: text('go') }] },
			{ type: 'divider' },
		]),
	).toEqual([]);
});

it('reports a block that departs from its type', () => {
	const errors = validateLayoutBlocks([{ type: 'header', text: 'not a text object' }]);

	expect(errors.map(({ path }) => path)).toEqual(expect.arrayContaining(['$input[0].text']));
});

it('reports unknown block types', () => {
	expect(validateLayoutBlocks([{ type: 'bogus' }])).not.toEqual([]);
});

it('reports blocks beyond the limit of the message or of the view', () => {
	const blocks = Array.from({ length: 51 }, () => ({ type: 'divider' }));

	expect(validateLayoutBlocks(blocks).map(({ path }) => path)).toEqual(['$input']);
	expect(validateLayoutBlocks(blocks, 100)).toEqual([]);
});

it('accepts a plan of tasks and reports one with more than 50', () => {
	const task = { task_id: 't', title: 'Step', status: 'pending' };
	const plan = (count: number) => [{ type: 'plan', title: 'Plan', tasks: Array.from({ length: count }, () => task) }];

	expect(validateLayoutBlocks(plan(50))).toEqual([]);
	expect(validateLayoutBlocks(plan(51)).map(({ path }) => path)).toEqual(['$input[0].tasks']);
});

it('reports a task card with an unknown status', () => {
	expect(validateLayoutBlocks([{ type: 'task_card', task_id: 't', title: 'Step', status: 'done' }]).length).toBeGreaterThan(0);
});

it('reports text beyond its limit', () => {
	expect(validateLayoutBlocks([{ type: 'header', text: text('a'.repeat(151)) }]).map(({ path }) => path)).toEqual(['$input[0].text.text']);
});

it.each([
	{ type: 'checkboxes', options: [{ text: text('A'), value: 'a' }] },
	{ type: 'radio_buttons', options: [{ text: text('A'), value: 'a' }] },
	{ type: 'timepicker' },
])('accepts the alternative element name $type', (element) => {
	expect(validateLayoutBlocks([{ type: 'actions', elements: [element] }])).toEqual([]);
});

it('accepts a carousel of cards with buttons that leave out their ids', () => {
	const card = {
		type: 'card',
		hero_image: { type: 'image', image_url: 'https://example.com/a.png', alt_text: 'a' },
		title: text('Card'),
		actions: [{ type: 'button', text: text('go') }],
	};

	expect(validateLayoutBlocks([card, { type: 'carousel', elements: [card] }, { type: 'alert', text: text('hi'), level: 'info' }])).toEqual(
		[],
	);
	expect(validateLayoutBlocks([{ type: 'alert', text: text('hi'), level: 'bogus' }])).not.toEqual([]);
	expect(validateLayoutBlocks([{ type: 'carousel', elements: [{ type: 'divider' }] }])).not.toEqual([]);
});

it('accepts a data table with buttons that leave out their ids and rejects invalid cells', () => {
	const cell = { type: 'raw_text', text: 'a' };
	const table = (rows: unknown[][]) => [{ type: 'data_table', caption: 'Table', rows }];
	const action = { type: 'action_cell', element: { type: 'button', text: text('go') }, fallback: { type: 'raw_number', value: 1 } };
	const rich = { type: 'rich_text', elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text: 'a' }] }] };

	expect(validateLayoutBlocks(table([[cell], [action], [rich], [{ type: 'raw_number', value: 2, text: 'two' }]]))).toEqual([]);
	expect(validateLayoutBlocks(table([[cell], [{ type: 'action_cell', element: { type: 'divider' } }]]))).not.toEqual([]);
	expect(validateLayoutBlocks(table([[cell], [{ type: 'raw_number', value: 'two' }]]))).not.toEqual([]);
	expect(validateLayoutBlocks([{ type: 'data_table', rows: [[cell], [cell]] }])).not.toEqual([]);
});

it('accepts data visualization charts and rejects malformed ones', () => {
	const series = [{ name: 'one', data: [{ label: 'a', value: 1 }] }];
	const block = (chart: unknown) => [{ type: 'data_visualization', title: 'Chart', chart }];

	expect(validateLayoutBlocks(block({ type: 'pie', segments: [{ label: 'a', value: 1 }] }))).toEqual([]);
	expect(validateLayoutBlocks(block({ type: 'area', series, axis_config: { categories: ['a'], x_label: 'x' } }))).toEqual([]);
	expect(validateLayoutBlocks(block({ type: 'donut', segments: [] }))).not.toEqual([]);
	expect(validateLayoutBlocks(block({ type: 'bar', series }))).not.toEqual([]);
	expect(validateLayoutBlocks([{ type: 'data_visualization', chart: { type: 'pie', segments: [] } }])).not.toEqual([]);
});

describe('preview blocks', () => {
	const preview = { type: 'preview', title: [text('Title')], description: [text('Description')] };
	const image = { url: 'https://example.com/a.png' };
	const externalUrl = 'https://example.com';

	it.each([
		['only an external link', { externalUrl }],
		['only an oembed link', { oembedUrl: externalUrl }],
		['a thumb and an external link', { thumb: image, externalUrl }],
		['a preview image and an external link', { preview: image, externalUrl }],
	])('accepts a block with %s', (_, fields) => {
		expect(validateLayoutBlocks([{ ...preview, ...fields }])).toEqual([]);
	});

	it.each([
		['a preview image without a url', { preview: {} }, '$input[0].preview.url'],
		['both a preview image and a thumb', { preview: image, thumb: image }, '$input[0].thumb'],
		['an external link that is not a string', { externalUrl: 5 }, '$input[0].externalUrl'],
		['an oembed link that is not a string', { oembedUrl: 5 }, '$input[0].oembedUrl'],
	])('reports a block with %s', (_, fields, path) => {
		expect(validateLayoutBlocks([{ ...preview, ...fields }]).map((error) => error.path)).toEqual([path]);
	});
});

describe('container and layout blocks', () => {
	const section = { type: 'section', text: text('hi'), accessory: { type: 'button', text: text('go'), actionId: 'go' } };
	const actions = { type: 'actions', elements: [{ type: 'button', text: text('go') }] };
	const container = { type: 'container', title: text('Box'), child_blocks: [section, actions] };
	const layout = {
		type: 'layout',
		label: 'Grid',
		rows: [{ items: [{ block: container, width: 'wide', horizontal_alignment: 'end' }, { block: section }] }],
		grid_lines: 'rows',
		fallback: [section],
	};

	it('accepts nested blocks whose elements leave out their ids', () => {
		expect(validateLayoutBlocks([container, layout])).toEqual([]);
	});

	it.each([
		['a markdown child in a container', { ...container, child_blocks: [{ type: 'markdown', text: 'x' }] }],
		['a card child in a container', { ...container, child_blocks: [{ type: 'card' }] }],
		['a markdown item in a layout', { ...layout, rows: [{ items: [{ block: { type: 'markdown', text: 'x' } }] }] }],
		['an unsupported fallback block', { ...layout, fallback: [container] }],
		['an unknown width', { ...layout, rows: [{ items: [{ block: section, width: 'huge' }] }] }],
		['an unknown alignment', { ...layout, rows: [{ items: [{ block: section, horizontal_alignment: 'left' }] }] }],
		['an unknown grid line', { ...layout, grid_lines: 'columns' }],
		['an unknown container width', { ...container, width: 'tiny' }],
		['a layout without a label', { ...layout, label: undefined }],
	])('rejects %s', (_, block) => {
		expect(validateLayoutBlocks([block])).not.toEqual([]);
	});
});
