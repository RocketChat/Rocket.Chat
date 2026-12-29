import { userEvent } from '@testing-library/user-event';
import type { RefObject } from 'react';

import { renderHook } from './testing.js';
import { useOutsideClick } from './useOutsideClick.js';

it('should call the callback when the user clicked outside the element', async () => {
	const ref: RefObject<HTMLElement> = {
		current: document.createElement('div'),
	};
	const cb = jest.fn();
	renderHook(() => useOutsideClick([ref], cb));

	const sibling = document.createElement('div');

	document.body.appendChild(ref.current);
	document.body.appendChild(sibling);

	expect(cb).not.toHaveBeenCalled();
	await userEvent.click(sibling);
	expect(cb).toHaveBeenCalled();
});

it('should call the callback when the user clicked outside the elements', async () => {
	const ref: RefObject<HTMLElement> = {
		current: document.createElement('div'),
	};
	const ref2: RefObject<HTMLElement | null> = { current: null };
	const cb = jest.fn();
	renderHook(() => useOutsideClick([ref, ref2], cb));

	const element2 = document.createElement('div');
	ref2.current = element2;
	const sibling = document.createElement('div');

	document.body.appendChild(ref.current);
	document.body.appendChild(element2);
	document.body.appendChild(sibling);

	expect(cb).not.toHaveBeenCalled();
	await userEvent.click(sibling);
	expect(cb).toHaveBeenCalled();
});

it('should not call the callback when the user clicked inside the element', async () => {
	const ref: RefObject<HTMLElement> = {
		current: document.createElement('div'),
	};
	const cb = jest.fn();
	renderHook(() => useOutsideClick([ref], cb));

	document.body.appendChild(ref.current);

	expect(cb).not.toHaveBeenCalled();
	await userEvent.click(ref.current);
	expect(cb).not.toHaveBeenCalled();
});

it('should not call the callback when the user clicked inside the elements', async () => {
	const ref: RefObject<HTMLElement> = {
		current: document.createElement('div'),
	};
	const ref2: RefObject<HTMLElement | null> = { current: null };
	const cb = jest.fn();
	renderHook(() => useOutsideClick([ref, ref2], cb));
	const element2 = document.createElement('div');
	ref2.current = element2;

	document.body.appendChild(ref.current);
	document.body.appendChild(element2);

	expect(cb).not.toHaveBeenCalled();
	await userEvent.click(ref.current);
	expect(cb).not.toHaveBeenCalled();
});

it('should not call the callback when the user clicked inside the element and their children', async () => {
	const ref: RefObject<HTMLElement> = {
		current: document.createElement('div'),
	};
	const cb = jest.fn();
	renderHook(() => useOutsideClick([ref], cb));
	const child = document.createElement('div');

	ref.current.appendChild(child);

	document.body.appendChild(ref.current);

	expect(cb).not.toHaveBeenCalled();
	await userEvent.click(child);
	expect(cb).not.toHaveBeenCalled();
});

it('should not call the callback when the user clicked inside of some given element and their children', async () => {
	const ref: RefObject<HTMLElement> = {
		current: document.createElement('div'),
	};
	const ref2: RefObject<HTMLElement | null> = { current: null };
	const cb = jest.fn();
	renderHook(() => useOutsideClick([ref, ref2], cb));
	const element2 = document.createElement('div');
	const child = document.createElement('div');
	ref2.current = element2;
	ref.current.appendChild(child);

	document.body.appendChild(ref.current);
	document.body.appendChild(element2);

	expect(cb).not.toHaveBeenCalled();
	await userEvent.click(child);
	expect(cb).not.toHaveBeenCalled();
});

it('should call the callback when clicking outside mounted elements with a null ref', async () => {
	const ref: RefObject<HTMLElement> = {
		current: document.createElement('div'),
	};
	const ref2: RefObject<HTMLElement | null> = {
		current: null,
	};
	const cb = jest.fn();

	renderHook(() => useOutsideClick([ref, ref2], cb));

	const sibling = document.createElement('div');

	document.body.appendChild(ref.current);
	document.body.appendChild(sibling);

	await userEvent.click(sibling);

	expect(cb).toHaveBeenCalledTimes(1);
});
it('should not call the callback when clicking inside a mounted element with a null ref', async () => {
	const element = document.createElement('div');
	const ref: RefObject<HTMLElement> = { current: element };
	const nullRef: RefObject<HTMLElement | null> = { current: null };
	const cb = jest.fn();

	renderHook(() => useOutsideClick([ref, nullRef], cb));

	document.body.appendChild(element);

	await userEvent.click(element);

	expect(cb).not.toHaveBeenCalled();
});

it('should not call the callback when all refs are null', async () => {
	const ref: RefObject<HTMLElement | null> = { current: null };
	const cb = jest.fn();

	renderHook(() => useOutsideClick([ref], cb));

	await userEvent.click(document.body);

	expect(cb).not.toHaveBeenCalled();
});

it('should preserve callback behavior when no refs are provided', async () => {
	const cb = jest.fn();

	renderHook(() => useOutsideClick([], cb));

	await userEvent.click(document.body);

	expect(cb).toHaveBeenCalledTimes(1);
});

it('ignores an undefined ref value alongside a mounted element', async () => {
	const element = document.createElement('div');
	const ref: RefObject<HTMLElement | null> = { current: null };
	const cb = jest.fn();

	renderHook(() => useOutsideClick([{ current: element }, ref], cb));
	// A JavaScript caller can leave current undefined.
	Reflect.set(ref, 'current', undefined);
	await userEvent.click(document.body);

	expect(cb).toHaveBeenCalledTimes(1);
});

it('ignores a missing event even when no refs are provided', () => {
	const spy = jest.spyOn(document, 'addEventListener');
	const cb = jest.fn();

	try {
		renderHook(() => useOutsideClick([], cb));
		const listener = spy.mock.calls.find(([type]) => type === 'mousedown')?.[1];
		if (typeof listener !== 'function') {
			throw new Error('Expected a mousedown listener');
		}
		Reflect.apply(listener, document, []);
		expect(cb).not.toHaveBeenCalled();
	} finally {
		spy.mockRestore();
	}
});
