import { createRef } from 'react';
import type { ReactElement } from 'react';

import type { Handle } from '../../types/Attributes.contract';
import { styled } from '../styled';
import { View } from '../View';
import { Pressable as renderPressable } from './Pressable.native';

jest.mock('react-native', () => ({ Pressable: 'RNPressable' }), { virtual: true });

const child = <span>Tag</span>;

const Plain = styled(View, { padding: 'x4', render: <span /> });
const Highlighted = styled(View, { backgroundColor: { default: 'transparent', press: 'rcx-stroke-light' } });
const Varied = styled(View, { variants: { look: { idle: { borderColor: { default: 'transparent', hover: 'rcx-stroke-light' } } } } });
const Derived = styled(Highlighted, { padding: 'x4' });

const press = (props: Parameters<typeof renderPressable>[0]['press']) =>
	renderPressable({ press: props, children: child }) as ReactElement<Record<string, unknown>>;

describe('Pressable on React Native', () => {
	it('renders the children unwrapped when nobody listens', () => {
		expect(press({}).props.children).toBe(child);
		expect(press({}).type).not.toBe('RNPressable');
		expect(press({ 'disabled': true, 'role': 'button', 'aria-label': 'Tag' }).type).not.toBe('RNPressable');
	});

	it.each([
		['onPress', 'onPress'],
		['onClick', 'onPress'],
		['onPointerDown', 'onPressIn'],
		['onPointerUp', 'onPressOut'],
		['onLongPress', 'onLongPress'],
	] as const)('maps %s to %s and nothing else', (from, to) => {
		const handler = jest.fn();
		const element = press({ [from]: handler });

		expect(element.type).toBe('RNPressable');
		expect(element.props.children).toBe(child);
		expect(Object.keys(element.props).filter((key) => key !== 'children')).toEqual([to]);
		(element.props[to] as () => void)();
		expect(handler).toHaveBeenCalledTimes(1);
		expect(handler).toHaveBeenCalledWith();
	});

	it.each([
		['its own style', <Highlighted key='own'>Tag</Highlighted>],
		['a variant', <Varied key='variant'>Tag</Varied>],
		['the frame it is made from', <Derived key='base'>Tag</Derived>],
	])('hands the press too to a frame with a look for an interaction state in %s, because it takes the touch first', (_place, children) => {
		const onPress = jest.fn();
		const element = renderPressable({ press: { onPress, role: 'button', testID: 'tag' }, children }) as ReactElement<{
			children: ReactElement<Record<string, unknown>>;
			onPress: () => void;
		}>;
		const frame = element.props.children;

		expect(frame.type).toBe(children.type);
		expect(frame.props).toEqual({ children: 'Tag', onPress: expect.any(Function) });
		(frame.props.onPress as () => void)();
		expect(onPress).toHaveBeenCalledTimes(1);
		element.props.onPress();
		expect(onPress).toHaveBeenCalledTimes(2);
	});

	it('leaves the press of any other frame, and of a disabled one, to the pressable around it', () => {
		const childOf = (children: ReactElement, disabled?: boolean) =>
			(renderPressable({ press: { onPress: jest.fn(), disabled }, children }) as ReactElement<{ children: ReactElement }>).props.children;
		const plain = <Plain />;
		const highlighted = <Highlighted />;

		expect(childOf(plain)).toBe(plain);
		expect(childOf(highlighted, true)).toBe(highlighted);
	});

	it('fires the deprecated onClick before onPress', () => {
		const calls: string[] = [];
		const element = press({ onClick: () => calls.push('onClick'), onPress: () => calls.push('onPress') });

		(element.props.onPress as () => void)();

		expect(calls).toEqual(['onClick', 'onPress']);
	});

	it('passes the disabled state, the role and the ARIA states through', () => {
		const element = press({ 'onPress': jest.fn(), 'disabled': true, 'role': 'link', 'aria-label': 'Open', 'aria-expanded': false });

		expect(element.props).toMatchObject({ 'disabled': true, 'role': 'link', 'aria-label': 'Open', 'aria-expanded': false });
	});

	it('forwards nothing besides the accessibility keys of a whole props object', () => {
		const whole = { 'onPress': jest.fn(), 'children': 'Tag', 'variant': 'primary', 'id': 'x', 'data-qa': 'y' };
		const element = press(whole);

		expect(Object.keys(element.props).sort()).toEqual(['children', 'onPress']);
	});

	it('passes the test ID through', () => {
		expect(press({ onPress: jest.fn(), testID: 'tag' }).props).toHaveProperty('testID', 'tag');
	});

	it('hands out the pressable, or the text that takes its press', () => {
		const ref = createRef<Handle>();
		const element = (text: boolean) =>
			renderPressable({ press: { onPress: jest.fn() }, children: child, text, ref }) as ReactElement<Record<string, unknown>>;

		expect(element(false).type).toBe('RNPressable');
		expect(element(false).props.ref).toBe(ref);
		expect(element(true).type).toBe('span');
		expect(element(true).props.ref).toBe(ref);
	});

	it('adds a key only for a handler that exists', () => {
		const element = press({ onPointerDown: jest.fn(), disabled: undefined });

		expect(Object.keys(element.props).sort()).toEqual(['children', 'onPressIn']);
	});

	it.each(['button', 'link', 'switch', 'checkbox'] as const)('maps the role %s to accessibilityRole', (role) => {
		const element = press({ onPress: jest.fn(), role });

		expect(element.props).toMatchObject({ role, accessibilityRole: role });
	});

	it('sets no accessibilityRole for a role React Native has none for', () => {
		expect(press({ onPress: jest.fn(), role: 'presentation' }).props).not.toHaveProperty('accessibilityRole');
	});

	it('maps the ARIA states to accessibilityState', () => {
		const element = press({
			'onPress': jest.fn(),
			'aria-disabled': 'true',
			'aria-checked': 'mixed',
			'aria-selected': false,
			'aria-expanded': true,
		});

		expect(element.props.accessibilityState).toEqual({ disabled: true, checked: 'mixed', selected: false, expanded: true });
	});

	it('passes aria-hidden as a boolean, the only value React Native reads', () => {
		expect(press({ 'onPress': jest.fn(), 'aria-hidden': 'true' }).props).toHaveProperty('aria-hidden', true);
		expect(press({ 'onPress': jest.fn(), 'aria-hidden': 'false' }).props).toHaveProperty('aria-hidden', false);
		expect(press({ onPress: jest.fn() }).props).not.toHaveProperty('aria-hidden');
	});

	it('maps aria-pressed to the checked state of a toggle', () => {
		expect(press({ 'onPress': jest.fn(), 'aria-pressed': true }).props.accessibilityState).toEqual({ checked: true });
		expect(press({ 'onPress': jest.fn(), 'aria-pressed': 'false' }).props.accessibilityState).toEqual({ checked: false });
	});

	it('lets disabled win over aria-disabled', () => {
		const element = press({ 'onPress': jest.fn(), 'disabled': false, 'aria-disabled': true });

		expect(element.props.accessibilityState).toEqual({ disabled: false });
	});

	it('sets no accessibilityState when no state is given', () => {
		expect(press({ onPress: jest.fn() }).props).not.toHaveProperty('accessibilityState');
	});

	it('hands a text frame the press itself instead of wrapping it', () => {
		const onPress = jest.fn();
		const frame = <span data-frame>Name</span>;
		const element = renderPressable({ press: { onPress, role: 'link', testID: 'name' }, children: frame, text: true }) as ReactElement<
			Record<string, unknown>
		>;

		expect(element.type).toBe('span');
		expect(element.props).toMatchObject({
			'data-frame': true,
			'children': 'Name',
			'role': 'link',
			'accessibilityRole': 'link',
			'testID': 'name',
		});
		(element.props.onPress as () => void)();
		expect(onPress).toHaveBeenCalledTimes(1);
	});

	it('draws a frame as the pressable instead of wrapping it', () => {
		const ref = createRef<Handle>();
		const frame = <span data-frame>Row</span>;
		const element = renderPressable({
			press: { onPress: jest.fn(), role: 'button', disabled: true },
			children: frame,
			frame: true,
			ref,
		}) as ReactElement<Record<string, unknown>>;
		const render = element.props.render as ReactElement<Record<string, unknown>>;

		expect(element.type).toBe('span');
		expect(element.props).toMatchObject({ 'data-frame': true, 'children': 'Row' });
		expect(element.props).not.toHaveProperty('onPress');
		expect(render.type).toBe('RNPressable');
		expect(render.props).toMatchObject({ role: 'button', disabled: true, onPress: expect.any(Function), ref });
	});

	it.each(['text', 'frame'] as const)('leaves a frame that takes the press as %s untouched when nobody listens', (mode) => {
		const frame = <span>Name</span>;

		expect(renderPressable({ press: {}, children: frame, [mode]: true })).toEqual(<>{frame}</>);
	});
});
