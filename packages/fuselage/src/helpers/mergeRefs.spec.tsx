import { render } from '@testing-library/react';
import { createRef } from 'react';

import { mergeRefs } from './mergeRefs';

it('should hand the element to every ref and run the cleanup a callback ref returns when it goes', () => {
	const objectRef = createRef<HTMLDivElement>();
	const cleanup = jest.fn();
	const callbackRef = jest.fn(() => cleanup);

	const { unmount } = render(<div data-testid='element' ref={mergeRefs(objectRef, callbackRef)} />);
	expect(objectRef.current).toBeInstanceOf(HTMLDivElement);
	expect(callbackRef).toHaveBeenCalledWith(objectRef.current);

	unmount();
	expect(cleanup).toHaveBeenCalledTimes(1);
	expect(objectRef.current).toBeNull();
	expect(callbackRef).toHaveBeenCalledTimes(1);
});

it('should give back the same function for the same refs', () => {
	const objectRef = createRef<HTMLDivElement>();
	const callbackRef = () => undefined;

	expect(mergeRefs(objectRef, undefined, callbackRef)).toBe(mergeRefs(objectRef, undefined, callbackRef));
	expect(mergeRefs(objectRef, callbackRef)).not.toBe(mergeRefs(callbackRef, objectRef));
});
