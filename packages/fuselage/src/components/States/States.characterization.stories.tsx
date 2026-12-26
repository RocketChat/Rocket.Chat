import type { Meta, StoryObj } from '@storybook/react';
import { createRef } from 'react';
import { expect, fn } from 'storybook/test';

import {
	States,
	StatesIcon,
	StatesLink,
	StatesSubtitle,
	StatesSuggestion,
	StatesSuggestionList,
	StatesSuggestionListItem,
	StatesSuggestionText,
	StatesTitle,
} from '.';
import { Icon } from '../../primitives';
import { ariaSnapshot, classContract, computed, expectForwards, isJsdom } from '../../testing/g0';

// G0 characterization of the States family on its develop implementation. A rewrite passes these unedited, in jest and in the
// compiled zero-runtime Storybook; see src/testing/README.md. StatesAction and StatesActions are a Button and a ButtonGroup,
// characterized with those.
export default {
	title: 'Characterization/States',
	component: States,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof States>;

type Story = StoryObj<typeof States>;

const forwarded = (part: string) => ({
	'className': 'consumer-class',
	'id': `${part}-id`,
	'title': `${part} title`,
	'data-qa': `${part}-qa`,
	'data-anything': 'anything',
	'aria-label': `${part} label`,
});

const refs = {
	states: createRef<HTMLDivElement>(),
	icon: createRef<HTMLElement>(),
	title: createRef<HTMLHeadingElement>(),
	subtitle: createRef<HTMLDivElement>(),
	suggestion: createRef<HTMLDivElement>(),
	text: createRef<HTMLDivElement>(),
	list: createRef<HTMLUListElement>(),
	item: createRef<HTMLLIElement>(),
	link: createRef<HTMLAnchorElement>(),
};

const handlers = {
	states: { onClick: fn() },
	icon: { onClick: fn(), onMouseEnter: fn() },
	title: { onClick: fn() },
	subtitle: { onClick: fn() },
	suggestion: { onClick: fn() },
	text: { onClick: fn() },
	list: { onClick: fn() },
	item: { onClick: fn() },
	link: { onClick: fn() },
};

// The parts that render a plain element forward a ref on develop, but their props do not declare one
const untypedRef = (part: keyof typeof refs) => ({ ref: refs[part] }) as object;

export const Forwarding: Story = {
	render: () => (
		<States {...untypedRef('states')} {...forwarded('states')} {...handlers.states}>
			<StatesIcon ref={refs.icon} name='magnifier' {...forwarded('icon')} {...handlers.icon} />
			<StatesTitle {...untypedRef('title')} {...forwarded('title')} {...handlers.title}>
				Title
			</StatesTitle>
			<StatesSubtitle {...untypedRef('subtitle')} {...forwarded('subtitle')} {...handlers.subtitle}>
				Subtitle
			</StatesSubtitle>
			<StatesSuggestion {...untypedRef('suggestion')} {...forwarded('suggestion')} {...handlers.suggestion}>
				<StatesSuggestionText {...untypedRef('text')} {...forwarded('text')} {...handlers.text}>
					You can try to:
				</StatesSuggestionText>
				<StatesSuggestionList {...untypedRef('list')} {...forwarded('list')} {...handlers.list}>
					<StatesSuggestionListItem {...untypedRef('item')} {...forwarded('item')} {...handlers.item}>
						Search by category
					</StatesSuggestionListItem>
				</StatesSuggestionList>
			</StatesSuggestion>
			<StatesLink ref={refs.link} href='#' {...forwarded('link')} {...handlers.link}>
				Link
			</StatesLink>
		</States>
	),
	play: async ({ canvasElement }) => {
		const parts = [
			['states', '.rcx-states'],
			['icon', 'i'],
			['title', 'h3'],
			['subtitle', '.rcx-states__subtitle'],
			['suggestion', '.rcx-states__suggestion'],
			['text', '.rcx-states__suggestion-text'],
			['list', 'ul'],
			['item', 'li'],
			['link', 'a'],
		] as const;
		for (const [part, selector] of parts) {
			await expectForwards(canvasElement, selector, { ...forwarded(part), ref: refs[part], handlers: handlers[part] });
		}
	},
};

export const TabIndex: Story = {
	render: () => (
		<States tabIndex={-1}>
			<StatesTitle tabIndex={-1}>Title</StatesTitle>
			<StatesSubtitle tabIndex={-1}>Subtitle</StatesSubtitle>
			<StatesSuggestion tabIndex={-1}>
				<StatesSuggestionText tabIndex={-1}>You can try to:</StatesSuggestionText>
				<StatesSuggestionList tabIndex={-1}>
					<StatesSuggestionListItem tabIndex={-1}>Search by category</StatesSuggestionListItem>
				</StatesSuggestionList>
			</StatesSuggestion>
			<StatesLink href='#' tabIndex={-1}>
				Link
			</StatesLink>
		</States>
	),
	play: async ({ canvasElement }) => {
		for (const selector of [
			'.rcx-states',
			'h3',
			'.rcx-states__subtitle',
			'.rcx-states__suggestion',
			'.rcx-states__suggestion-text',
			'ul',
			'li',
			'a',
		]) {
			await expect(canvasElement.querySelector(selector)).toHaveAttribute('tabindex', '-1');
		}
	},
};

const everyPart = (
	<States>
		<StatesIcon name='magnifier' />
		<StatesIcon name='warning' variation='danger' />
		<StatesIcon name='check' variation='success' />
		<StatesIcon name='warning' variation='warning' />
		<StatesIcon name='info' variation='primary' />
		<StatesTitle>No app matches</StatesTitle>
		<StatesSubtitle>No Marketplace matches</StatesSubtitle>
		<StatesSuggestion>
			<StatesSuggestionText>You can try to:</StatesSuggestionText>
			<StatesSuggestionList>
				<StatesSuggestionListItem>Search by category</StatesSuggestionListItem>
				<StatesSuggestionListItem>Search for a more general term</StatesSuggestionListItem>
			</StatesSuggestionList>
		</StatesSuggestion>
		<StatesLink href='#'>Learn more</StatesLink>
	</States>
);

export const AriaTree: Story = {
	render: () => everyPart,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- heading "No app matches" [level=3]',
				'- text: "No Marketplace matches"',
				'- text: "You can try to:"',
				'- list:',
				'  - listitem:',
				'    - text: "Search by category"',
				'  - listitem:',
				'    - text: "Search for a more general term"',
				'- link "Learn more"',
			].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyPart,
	play: async ({ canvasElement }) => {
		const icon = (index: number, name: string, variation?: string) =>
			`root > div > i[${index}]: rcx-box rcx-box--full rcx-icon rcx-icon--name-${name} rcx-states__icon${variation ? ` rcx-states__icon--${variation}` : ''}`;
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div: rcx-states',
				icon(0, 'magnifier'),
				icon(1, 'warning', 'danger'),
				icon(2, 'check', 'success'),
				icon(3, 'warning', 'warning'),
				icon(4, 'info', 'primary'),
				'root > div > h3: rcx-states__title',
				'root > div > div[0]: rcx-states__subtitle',
				'root > div > div[1]: rcx-states__suggestion',
				'root > div > div[1] > div: rcx-states__suggestion-text',
				'root > div > div[1] > ul: rcx-states__list',
				'root > div > div[1] > ul > li[0]: rcx-states__list-item',
				'root > div > div[1] > ul > li[0] > span: rcx-states__list-item-wrapper',
				'root > div > div[1] > ul > li[1]: rcx-states__list-item',
				'root > div > div[1] > ul > li[1] > span: rcx-states__list-item-wrapper',
				'root > div > a: rcx-box rcx-box--full rcx-states__link',
			].join('\n'),
		);
	},
};

const byTestId = (root: Element, testId: string) => root.querySelector(`[data-testid="${testId}"]`) as Element;

export const Layout: Story = {
	render: () => (
		<States data-testid='states'>
			<StatesTitle data-testid='title'>No app matches</StatesTitle>
			<StatesSubtitle data-testid='subtitle'>No Marketplace matches</StatesSubtitle>
			<StatesSuggestion data-testid='suggestion'>
				<StatesSuggestionText data-testid='text'>You can try to:</StatesSuggestionText>
				<StatesSuggestionList data-testid='list'>
					<StatesSuggestionListItem data-testid='item'>Search by category</StatesSuggestionListItem>
				</StatesSuggestionList>
			</StatesSuggestion>
			<StatesLink href='#' data-testid='link'>
				Learn more
			</StatesLink>
			<Icon name='rocket' color='secondary-info' data-testid='font-secondary-info' />
			<Icon name='rocket' color='default' data-testid='font-default' />
			<Icon name='rocket' color='info' data-testid='font-info' />
		</States>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		const part = (testId: string) => byTestId(canvasElement, testId);
		const style = (testId: string, property: string) => computed(part(testId), property);

		await expect(style('states', 'display')).toBe('flex');
		await expect(style('states', 'flex-direction')).toBe('column');
		await expect(style('states', 'justify-content')).toBe('center');
		await expect(style('states', 'align-items')).toBe('center');
		await expect(style('states', 'padding')).toBe('16px');
		await expect(style('states', 'color')).toBe(style('font-secondary-info', 'color'));

		await expect(style('title', 'margin')).toBe('0px 0px 8px');
		await expect(style('title', 'text-align')).toBe('center');
		await expect(style('title', 'color')).toBe(style('font-default', 'color'));
		await expect(style('title', 'font-size')).toBe('20px');
		await expect(style('title', 'line-height')).toBe('28px');
		await expect(style('title', 'font-weight')).toBe('700');

		for (const testId of ['subtitle', 'suggestion', 'list']) {
			await expect(style(testId, 'display')).toBe('flex');
			await expect(style(testId, 'flex-direction')).toBe('column');
			await expect(style(testId, 'align-items')).toBe('center');
			await expect(style(testId, 'max-width')).toBe('462px');
			await expect(style(testId, 'text-align')).toBe('center');
			await expect(style(testId, 'padding')).toBe('0px');
		}
		await expect(style('subtitle', 'margin')).toBe('0px 0px 24px');
		await expect(style('suggestion', 'margin')).toBe('0px 0px 24px');
		await expect(style('list', 'margin')).toBe('0px');
		await expect(style('subtitle', 'font-size')).toBe('16px');
		for (const testId of ['text', 'item']) {
			await expect(style(testId, 'font-size')).toBe('14px');
			await expect(style(testId, 'font-weight')).toBe('500');
		}
		await expect(style('list', 'list-style-type')).toBe('disc');
		await expect(style('list', 'list-style-position')).toBe('outside');

		const wrapper = part('item').querySelector('span') as Element;
		await expect(computed(wrapper, 'margin-inline-start')).toBe('-4px');

		await expect(style('link', 'margin-block')).toBe('16px');
		await expect(style('link', 'color')).toBe(style('font-info', 'color'));
		await expect(style('link', 'font-size')).toBe('14px');
	},
};

export const Icons: Story = {
	render: () => (
		<States>
			<StatesIcon name='magnifier' data-testid='default' />
			<StatesIcon name='magnifier' size='x16' data-testid='x16' />
			<StatesIcon name='warning' variation='danger' data-testid='danger' />
			<StatesIcon name='check' variation='success' data-testid='success' />
			<StatesIcon name='warning' variation='warning' data-testid='warning' />
			<StatesIcon name='info' variation='primary' data-testid='primary' />
			<StatesIcon name='warning' variation='danger' color='status-font-on-success' data-testid='color-over-variation' />
			<Icon name='rocket' size='x32' data-testid='icon-x32' />
			<Icon name='rocket' size='x16' data-testid='icon-x16' />
			<Icon name='rocket' color='secondary-info' data-testid='font-secondary-info' />
			<Icon name='rocket' color='status-font-on-danger' data-testid='font-danger' />
			<Icon name='rocket' color='status-font-on-success' data-testid='font-success' />
			<Icon name='rocket' color='status-font-on-warning' data-testid='font-warning' />
			<Icon name='rocket' color='status-font-on-info' data-testid='font-primary' />
		</States>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		const style = (testId: string, property: string) => computed(byTestId(canvasElement, testId), property);

		// Without a size, the glyph is as large as an Icon of x32; a consumer size wins
		await expect(style('default', 'font-size')).toBe(style('icon-x32', 'font-size'));
		await expect(style('x16', 'font-size')).toBe(style('icon-x16', 'font-size'));

		await expect(style('default', 'padding')).toBe('16px');
		await expect(style('default', 'margin-block-end')).toBe('20px');
		await expect(style('default', 'border-radius')).toBe('9999px');
		await expect(style('default', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
		await expect(style('default', 'color')).toBe(style('font-secondary-info', 'color'));

		for (const variation of ['danger', 'success', 'warning', 'primary']) {
			await expect(style(variation, 'color')).toBe(style(`font-${variation}`, 'color'));
			await expect(style(variation, 'background-color')).toBe(style('default', 'background-color'));
		}

		// The color prop wins over a variation's color
		await expect(style('color-over-variation', 'color')).toBe(style('font-success', 'color'));
	},
};
