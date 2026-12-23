import type { Meta, StoryObj } from '@storybook/react';
import { createRef } from 'react';
import { expect, fn } from 'storybook/test';

import { ariaSnapshot, classContract, expectComputed, expectForwards, isJsdom, skipA11yRules } from '../../testing/g0.js';
import Text from './Text.js';
import type { TextColor, TextFontScale, TextProps } from './Text.js';

// G0 characterization of Text on its develop implementation. A rewrite passes these unedited, in jest and in the compiled
// zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/Text',
	component: Text,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof Text>;

type Story = StoryObj<typeof Text>;

const onClick = fn();
const forwardedRef = createRef<HTMLElement>();

export const Forwarding: Story = {
	render: () => (
		<Text
			is='span'
			ref={forwardedRef}
			className='consumer-class'
			id='text-id'
			title='text title'
			data-qa='text-qa'
			data-anything='anything'
			aria-label='text label'
			onClick={onClick}
		>
			Hello
		</Text>
	),
	play: async ({ canvasElement }) => {
		await expectForwards(canvasElement, 'span', {
			'className': 'consumer-class',
			'id': 'text-id',
			'title': 'text title',
			'data-qa': 'text-qa',
			'data-anything': 'anything',
			'aria-label': 'text label',
			'ref': forwardedRef,
			'handlers': { onClick },
		});
	},
};

export const ElementAttributes: Story = {
	render: () => (
		<div>
			<Text is='label' htmlFor='field'>
				Label
			</Text>
			<input id='field' />
			<Text is='time' dateTime='2026-12-08'>
				Today
			</Text>
		</div>
	),
	play: async ({ canvasElement }) => {
		await expect(canvasElement.querySelector('label')).toHaveAttribute('for', 'field');
		await expect(canvasElement.querySelector('time')).toHaveAttribute('datetime', '2026-12-08');
	},
};

const tags: NonNullable<TextProps['is']>[] = [
	'div',
	'span',
	'p',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'label',
	'legend',
	'strong',
	'em',
	'small',
	'time',
	'dt',
	'dd',
	'li',
	'figcaption',
];

const fontScales: TextFontScale[] = ['hero', 'h1', 'h2', 'h3', 'h4', 'h5', 'p1', 'p1m', 'p1b', 'p2', 'p2m', 'p2b', 'c1', 'c2', 'micro'];

const colors: TextColor[] = [
	'white',
	'disabled',
	'annotation',
	'hint',
	'secondary-info',
	'default',
	'titles-labels',
	'info',
	'danger',
	'pure-black',
	'pure-white',
	'status-font-on-info',
	'status-font-on-primary',
	'status-font-on-success',
	'status-font-on-warning',
	'status-font-on-warning-2',
	'status-font-on-danger',
	'status-font-on-service-1',
	'status-font-on-service-2',
];

// Each tag where its parent allows it: list items in a list, terms in a description list, a legend in a fieldset, a caption in a figure
const renderTag = (is: NonNullable<TextProps['is']>) => {
	switch (is) {
		case 'li':
			return (
				<ul key={is}>
					<Text is='li'>li</Text>
				</ul>
			);
		case 'dt':
		case 'dd':
			return (
				<dl key={is}>
					<Text is={is}>{is}</Text>
				</dl>
			);
		case 'legend':
			return (
				<fieldset key={is}>
					<Text is='legend'>legend</Text>
				</fieldset>
			);
		case 'figcaption':
			return (
				<figure key={is}>
					<Text is='figcaption'>figcaption</Text>
				</figure>
			);
		default:
			return (
				<Text key={is} is={is}>
					{is}
				</Text>
			);
	}
};

const everyVariation = (
	<div>
		{tags.map(renderTag)}
		{fontScales.map((fontScale) => (
			<Text key={fontScale} fontScale={fontScale}>
				{fontScale}
			</Text>
		))}
		{colors.map((color) => (
			<Text key={color} color={color}>
				{color}
			</Text>
		))}
		<Text truncate>truncated</Text>
		<Text breakWords>https://example.com/a/very/long/link</Text>
		<Text is='p' fontScale='p2m' color='hint' truncate breakWords>
			combined
		</Text>
	</div>
);

export const AriaTree: Story = {
	// the story renders a lone dt and a lone dd to check each element
	parameters: skipA11yRules('definition-list'),
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- text: "div"',
				'- text: "span"',
				'- text: "p"',
				'- heading "h1" [level=1]',
				'- heading "h2" [level=2]',
				'- heading "h3" [level=3]',
				'- heading "h4" [level=4]',
				'- heading "h5" [level=5]',
				'- heading "h6" [level=6]',
				'- text: "label"',
				'- text: "legend"',
				'- text: "strong"',
				'- text: "em"',
				'- text: "small"',
				'- text: "time"',
				'- text: "dt"',
				'- text: "dd"',
				'- list:',
				'  - listitem:',
				'    - text: "li"',
				'- text: "figcaption"',
				'- text: "hero"',
				'- text: "h1"',
				'- text: "h2"',
				'- text: "h3"',
				'- text: "h4"',
				'- text: "h5"',
				'- text: "p1"',
				'- text: "p1m"',
				'- text: "p1b"',
				'- text: "p2"',
				'- text: "p2m"',
				'- text: "p2b"',
				'- text: "c1"',
				'- text: "c2"',
				'- text: "micro"',
				'- text: "white"',
				'- text: "disabled"',
				'- text: "annotation"',
				'- text: "hint"',
				'- text: "secondary-info"',
				'- text: "default"',
				'- text: "titles-labels"',
				'- text: "info"',
				'- text: "danger"',
				'- text: "pure-black"',
				'- text: "pure-white"',
				'- text: "status-font-on-info"',
				'- text: "status-font-on-primary"',
				'- text: "status-font-on-success"',
				'- text: "status-font-on-warning"',
				'- text: "status-font-on-warning-2"',
				'- text: "status-font-on-danger"',
				'- text: "status-font-on-service-1"',
				'- text: "status-font-on-service-2"',
				'- text: "truncated"',
				'- text: "https://example.com/a/very/long/link"',
				'- text: "combined"',
			].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	// the story renders a lone dt and a lone dd to check each element
	parameters: skipA11yRules('definition-list'),
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div > div[0]: rcx-text',
				'root > div > span: rcx-text',
				'root > div > p[0]: rcx-text',
				'root > div > h1: rcx-text',
				'root > div > h2: rcx-text',
				'root > div > h3: rcx-text',
				'root > div > h4: rcx-text',
				'root > div > h5: rcx-text',
				'root > div > h6: rcx-text',
				'root > div > label: rcx-text',
				'root > div > fieldset > legend: rcx-text',
				'root > div > strong: rcx-text',
				'root > div > em: rcx-text',
				'root > div > small: rcx-text',
				'root > div > time: rcx-text',
				'root > div > dl[0] > dt: rcx-text',
				'root > div > dl[1] > dd: rcx-text',
				'root > div > ul > li: rcx-text',
				'root > div > figure > figcaption: rcx-text',
				'root > div > div[1]: rcx-text rcx-text--font-scale-hero',
				'root > div > div[2]: rcx-text rcx-text--font-scale-h1',
				'root > div > div[3]: rcx-text rcx-text--font-scale-h2',
				'root > div > div[4]: rcx-text rcx-text--font-scale-h3',
				'root > div > div[5]: rcx-text rcx-text--font-scale-h4',
				'root > div > div[6]: rcx-text rcx-text--font-scale-h5',
				'root > div > div[7]: rcx-text rcx-text--font-scale-p1',
				'root > div > div[8]: rcx-text rcx-text--font-scale-p1m',
				'root > div > div[9]: rcx-text rcx-text--font-scale-p1b',
				'root > div > div[10]: rcx-text rcx-text--font-scale-p2',
				'root > div > div[11]: rcx-text rcx-text--font-scale-p2m',
				'root > div > div[12]: rcx-text rcx-text--font-scale-p2b',
				'root > div > div[13]: rcx-text rcx-text--font-scale-c1',
				'root > div > div[14]: rcx-text rcx-text--font-scale-c2',
				'root > div > div[15]: rcx-text rcx-text--font-scale-micro',
				'root > div > div[16]: rcx-text rcx-text--color-white',
				'root > div > div[17]: rcx-text rcx-text--color-disabled',
				'root > div > div[18]: rcx-text rcx-text--color-annotation',
				'root > div > div[19]: rcx-text rcx-text--color-hint',
				'root > div > div[20]: rcx-text rcx-text--color-secondary-info',
				'root > div > div[21]: rcx-text rcx-text--color-default',
				'root > div > div[22]: rcx-text rcx-text--color-titles-labels',
				'root > div > div[23]: rcx-text rcx-text--color-info',
				'root > div > div[24]: rcx-text rcx-text--color-danger',
				'root > div > div[25]: rcx-text rcx-text--color-pure-black',
				'root > div > div[26]: rcx-text rcx-text--color-pure-white',
				'root > div > div[27]: rcx-text rcx-text--color-status-font-on-info',
				'root > div > div[28]: rcx-text rcx-text--color-status-font-on-primary',
				'root > div > div[29]: rcx-text rcx-text--color-status-font-on-success',
				'root > div > div[30]: rcx-text rcx-text--color-status-font-on-warning',
				'root > div > div[31]: rcx-text rcx-text--color-status-font-on-warning-2',
				'root > div > div[32]: rcx-text rcx-text--color-status-font-on-danger',
				'root > div > div[33]: rcx-text rcx-text--color-status-font-on-service-1',
				'root > div > div[34]: rcx-text rcx-text--color-status-font-on-service-2',
				'root > div > div[35]: rcx-text rcx-text--truncate',
				'root > div > div[36]: rcx-text rcx-text--break-words',
				'root > div > p[1]: rcx-text rcx-text--break-words rcx-text--color-hint rcx-text--font-scale-p2m rcx-text--truncate',
			].join('\n'),
		);
	},
};

export const InheritsWithoutProps: Story = {
	render: () => (
		<div style={{ color: 'rgb(1, 2, 3)', fontSize: '21px' }}>
			<Text>inherits</Text>
			<Text is='p'>paragraph</Text>
		</div>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		const [text, paragraph] = [...canvasElement.querySelectorAll('.rcx-text')];
		await expectComputed(text, 'color', 'rgb(1, 2, 3)');
		await expectComputed(text, 'font-size', '21px');
		await expectComputed(paragraph, 'margin-top', '0px');
		await expectComputed(paragraph, 'margin-bottom', '0px');
	},
};

export const Truncate: Story = {
	render: () => (
		<div style={{ width: 80 }}>
			<Text truncate>A line far too long to fit</Text>
			<Text breakWords>https://example.com/averyveryverylongword</Text>
		</div>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		const [truncated, broken] = [...canvasElement.querySelectorAll('.rcx-text')];
		await expectComputed(truncated, 'white-space', 'nowrap');
		await expectComputed(truncated, 'text-overflow', 'ellipsis');
		await expectComputed(truncated, 'overflow', 'hidden');
		await expectComputed(broken, 'overflow-wrap', 'anywhere');
	},
};
