import { upsert } from './upsert';

const message = (_id: string, seconds: number) => ({ _id, ts: new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString() });
const first = message('first', 10);
const second = message('second', 20);
const third = message('third', 30);
const insert = (rows: (typeof first)[], item: typeof first, rank: (row: typeof first) => string | number = ({ ts }) => ts) =>
	upsert(rows, item, ({ _id }) => _id === item._id, rank);

it.each([
	[5, 0],
	[15, 1],
	[20, 2],
	[40, 3],
])('inserts a message at timestamp %i into position %i', (seconds, index) => {
	const history = [first, second, third];
	const item = message('new', seconds);
	const expected = [...history];
	expected.splice(index, 0, item);
	expect(insert(history, item)).toEqual(expected);
});

it('supports numeric ranks used by trigger messages', () => {
	const item = message('trigger', 25);
	expect(insert([first, second, third], item, ({ ts }) => Date.parse(ts))).toEqual([first, second, item, third]);
});

it('inserts into an empty history', () => {
	expect(insert([], first)).toEqual([first]);
});

it('replaces a matching message in place', () => {
	const history = [first, second];
	const edited = { ...first, text: 'edited' };
	expect(insert(history, edited)).toBe(history);
	expect(history).toEqual([edited, second]);
});
