import type { ScrollPosition } from './isAtBottomAfterScroll';
import { isAtBottomAfterScroll } from './isAtBottomAfterScroll';

const threshold = 60;

const position = (offset: number, distance: number, contentSize = 1000): ScrollPosition => ({ offset, distance, contentSize });

describe('isAtBottomAfterScroll', () => {
	it.each<{
		description: string;
		following: boolean;
		current: ScrollPosition;
		previous: ScrollPosition | undefined;
		expected: boolean;
	}>([
		{
			description: 'follows when the list is at the bottom',
			following: true,
			current: position(500, 0),
			previous: position(500, 40),
			expected: true,
		},
		{
			description: 'follows when the list is within the threshold',
			following: false,
			current: position(440, 60),
			previous: undefined,
			expected: true,
		},
		{
			description: 'follows when the content grew below the viewport',
			following: true,
			current: position(500, 260),
			previous: position(500, 0),
			expected: true,
		},
		{
			description: 'follows when a measurement shrank the content and the browser clamped the offset',
			following: true,
			current: position(440, 80, 940),
			previous: position(500, 0),
			expected: true,
		},
		{
			description: 'follows when the content shrank and grew again after the clamp',
			following: true,
			current: position(440, 100, 1040),
			previous: position(440, 0, 940),
			expected: true,
		},
		{
			description: 'follows when the viewport moved down',
			following: true,
			current: position(600, 0),
			previous: position(500, 0),
			expected: true,
		},
		{
			description: 'stops following when the user scrolls up',
			following: true,
			current: position(300, 200),
			previous: position(500, 0),
			expected: false,
		},
		{
			description: 'stays away from the bottom when the user keeps scrolling up',
			following: false,
			current: position(300, 200),
			previous: position(500, 0),
			expected: false,
		},
		{
			description: 'follows until a previous position was observed',
			following: true,
			current: position(300, 200),
			previous: undefined,
			expected: true,
		},
	])('$description', ({ following, current, previous, expected }) => {
		expect(isAtBottomAfterScroll(following, current, previous, threshold)).toBe(expected);
	});
});
