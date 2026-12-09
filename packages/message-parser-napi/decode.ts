import type { Block, CodeLine, Emoji, Inline, List, ListItem, Plain, Task } from './ast';

// SK enum values (must match parser.rs #[repr(u8)])
const SK_Paragraph = 0;
const SK_Heading = 1;
const SK_Code = 2;
const SK_BigEmoji = 3;
const SK_OrderedList = 4;
const SK_UnorderedList = 5;
const SK_Tasks = 6;
const SK_Quote = 7;
const SK_Katex = 8;
const SK_SpoilerBlock = 11;
const SK_Table = 12;
const SK_CodeLine = 15;
const SK_ListItem = 16;
const SK_TaskItem = 17;
const SK_NestedListLine = 18;
const SK_Bold = 19;
const SK_Italic = 20;
const SK_Strike = 21;
const SK_InlineCode = 22;
const SK_MentionUser = 25;
const SK_MentionChannel = 26;
const SK_Link = 27;
const SK_Image = 28;
const SK_InlineKatex = 29;
const SK_Timestamp = 30;
const SK_Color = 31;
const SK_Spoiler = 32;

// Event tags (must match serialize_flat)
const EV_START = 1;
const EV_FINISH = 2;
const EV_LEAF_TEXT = 3;
const EV_LEAF_STR = 4;
const EV_LEAF_EMOJI = 5;
const EV_LEAF_UNICODE_EMOJI = 6;
const EV_LEAF_LINEBREAK = 7;
const EV_LEAF_HR = 8;
const EV_DATA_STR = 9;
const EV_DATA_U8 = 10;

type Event =
	| [1 | 2 | 10, number]
	| [3 | 6 | 8 | 9, number, number]
	| [4, number, number, number]
	| [5, number, number, number, number]
	| [7];

function plain(value: string): Plain {
	return { type: 'PLAIN_TEXT', value };
}

function reducePlainTexts(arr: Inline[]): Inline[] {
	if (arr.length <= 1) return arr;
	const out: Inline[] = [];
	for (let i = 0; i < arr.length; i++) {
		const cur = arr[i];
		const prev = out[out.length - 1];
		if (cur.type === 'PLAIN_TEXT' && prev?.type === 'PLAIN_TEXT') {
			prev.value += cur.value;
		} else {
			out.push(cur);
		}
	}
	return out;
}

// oxlint-disable-next-line complexity -- The native format assigns a distinct payload and output shape to each event kind.
function decode(buf: Uint8Array, input: string): Block[] {
	const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
	const eventCount = dv.getUint32(0, true);
	const stOff = dv.getUint32(4, true);
	const inputBuf = Buffer.from(input, 'utf8');

	let p = 8; // cursor in event area

	function readStr(off: number, len: number) {
		return Buffer.from(buf.buffer, buf.byteOffset + stOff + off, len).toString('utf8');
	}

	function sliceInput(start: number, end: number) {
		return inputBuf.toString('utf8', start, end);
	}

	// Pre-decode all events into typed arrays for speed
	const events = new Array<Event>(eventCount);
	for (let i = 0; i < eventCount; i++) {
		const tag = buf[p++];
		switch (tag) {
			case EV_START:
				events[i] = [1, buf[p++]];
				break;
			case EV_FINISH:
				events[i] = [2, buf[p++]];
				break;
			case EV_LEAF_TEXT: {
				const s = dv.getUint32(p, true);
				p += 4;
				const e = dv.getUint32(p, true);
				p += 4;
				events[i] = [3, s, e];
				break;
			}
			case EV_LEAF_STR: {
				const sk = buf[p++];
				const s = dv.getUint32(p, true);
				p += 4;
				const e = dv.getUint32(p, true);
				p += 4;
				events[i] = [4, sk, s, e];
				break;
			}
			case EV_LEAF_EMOJI: {
				const off1 = dv.getUint32(p, true);
				p += 4;
				const len1 = dv.getUint16(p, true);
				p += 2;
				const off2 = dv.getUint32(p, true);
				p += 4;
				const len2 = dv.getUint16(p, true);
				p += 2;
				events[i] = [5, off1, len1, off2, len2];
				break;
			}
			case EV_LEAF_UNICODE_EMOJI: {
				const off = dv.getUint32(p, true);
				p += 4;
				const len = dv.getUint16(p, true);
				p += 2;
				events[i] = [6, off, len];
				break;
			}
			case EV_LEAF_LINEBREAK:
				events[i] = [7];
				break;
			case EV_LEAF_HR: {
				const s = dv.getUint32(p, true);
				p += 4;
				const e = dv.getUint32(p, true);
				p += 4;
				events[i] = [8, s, e];
				break;
			}
			case EV_DATA_STR: {
				const off = dv.getUint32(p, true);
				p += 4;
				const len = dv.getUint16(p, true);
				p += 2;
				events[i] = [9, off, len];
				break;
			}
			case EV_DATA_U8:
				events[i] = [10, buf[p++]];
				break;
		}
	}

	let ei = 0; // event index

	function collectNestedLines(parentSk: number) {
		const lines = [];
		const savedEi = ei;
		let scan = savedEi;
		while (scan < events.length) {
			const ev = events[scan];
			if (ev[0] === 2 && ev[1] === parentSk) break;
			if (ev[0] === 1 && ev[1] === SK_NestedListLine) {
				scan++;
				let indentWidth = 0;
				let marker = '-';
				let number;
				const indentEvent = events[scan];
				if (scan < events.length && indentEvent[0] === 9) {
					indentWidth = parseInt(readStr(indentEvent[1], indentEvent[2])) || 0;
					scan++;
				}
				const markerEvent = events[scan];
				if (scan < events.length && markerEvent[0] === 9) {
					marker = readStr(markerEvent[1], markerEvent[2]);
					scan++;
				}
				const numberEvent = events[scan];
				if (marker === 'ordered' && scan < events.length && numberEvent[0] === 9) {
					number = parseInt(readStr(numberEvent[1], numberEvent[2]));
					scan++;
				}
				const lineInlines = [];
				while (scan < events.length) {
					const child = events[scan];
					if (child[0] === 2 && child[1] === SK_NestedListLine) {
						scan++;
						break;
					}
					if (child[0] === 3) {
						lineInlines.push(plain(sliceInput(child[1], child[2])));
					}
					scan++;
				}
				lines.push({ indentWidth, marker, inlines: reducePlainTexts(lineInlines), number });
			} else {
				scan++;
			}
		}
		return lines;
	}

	function applyNestedLists(lines: ReturnType<typeof collectNestedLines>): List[] {
		const result: List[] = [];
		let i = 0;
		while (i < lines.length) {
			const firstWidth = lines[i].indentWidth;
			const firstMarker = lines[i].marker;
			const items = [];
			while (i < lines.length && lines[i].marker === firstMarker && lines[i].indentWidth <= firstWidth) {
				const itemWidth = lines[i].indentWidth;
				const { inlines, number } = lines[i];
				i++;
				const start = i;
				while (i < lines.length && lines[i].indentWidth > itemWidth) i++;
				const nestedResult = start < i ? applyNestedLists(lines.slice(start, i)) : undefined;
				const item: ListItem = { type: 'LIST_ITEM', value: inlines };
				if (number !== undefined) item.number = number;
				if (nestedResult && nestedResult.length > 0) item.nested = nestedResult;
				items.push(item);
			}
			if (firstMarker === 'ordered') {
				result.push({ type: 'ORDERED_LIST', value: items });
			} else {
				result.push({ type: 'UNORDERED_LIST', value: items });
			}
		}
		return result;
	}

	// oxlint-disable-next-line complexity -- Inline syntax kinds have distinct child and metadata layouts.
	function collectInlines(parentSk: number): Inline[] {
		const inlines: Inline[] = [];

		while (ei < events.length) {
			const ev = events[ei];
			const tag = ev[0];

			if (tag === 2 /* FINISH */ && ev[1] === parentSk) {
				ei++;
				return inlines;
			}

			if (tag === 1 /* START */) {
				const sk = ev[1];
				ei++;

				if (sk === SK_NestedListLine) {
					while (ei < events.length) {
						if (events[ei][0] === 2 && events[ei][1] === SK_NestedListLine) {
							ei++;
							break;
						}
						ei++;
					}
					continue;
				}

				if (sk === SK_Timestamp) {
					let timestamp = '';
					let format = 't';
					let fbStart = 0;
					let fbEnd = 0;
					while (ei < events.length) {
						const e = events[ei];
						if (e[0] === 2 && e[1] === SK_Timestamp) {
							ei++;
							break;
						}
						if (e[0] === 9) {
							const s = readStr(e[1], e[2]);
							if (!timestamp) timestamp = s;
							else format = s;
						}
						if (e[0] === 3) {
							fbStart = e[1];
							fbEnd = e[2];
						}
						ei++;
					}
					inlines.push({ type: 'TIMESTAMP', value: { timestamp, format }, fallback: [fbStart, fbEnd] });
					continue;
				}

				const children = reducePlainTexts(collectInlines(sk));
				let inline: Inline;

				switch (sk) {
					case SK_Bold:
						inline = { type: 'BOLD', value: children };
						break;
					case SK_Italic:
						inline = { type: 'ITALIC', value: children };
						break;
					case SK_Strike:
						inline = { type: 'STRIKE', value: children };
						break;
					case SK_Spoiler:
						inline = { type: 'SPOILER', value: children };
						break;
					case SK_Link: {
						let href = '';
						// Look back for DataStr before the Finish
						for (let j = ei - 2; j >= 0; j--) {
							const child = events[j];
							if (child[0] === 9) {
								href = readStr(child[1], child[2]);
								break;
							}
							if (child[0] === 1) break;
						}
						const label = children.length === 0 && href ? [plain(href)] : children;
						inline = { type: 'LINK', value: { src: plain(href), label } };
						break;
					}
					case SK_Image: {
						let href = '';
						for (let j = ei - 2; j >= 0; j--) {
							const child = events[j];
							if (child[0] === 9) {
								href = readStr(child[1], child[2]);
								break;
							}
							if (child[0] === 1) break;
						}
						const labelText = children.length > 0 && children[0].type === 'PLAIN_TEXT' && children[0].value ? children[0].value : href;
						inline = { type: 'IMAGE', value: { src: plain(href), label: plain(labelText) } };
						break;
					}
					case SK_Paragraph:
					case SK_BigEmoji:
						inlines.push(...children);
						continue;
					default:
						inlines.push(...children);
						continue;
				}
				inlines.push(inline);
				continue;
			}

			if (tag === 9 /* DATA_STR */) {
				ei++;
				continue;
			}

			if (tag === 3 /* LEAF_TEXT */) {
				inlines.push(plain(sliceInput(ev[1], ev[2])));
				ei++;
				continue;
			}

			if (tag === 4 /* LEAF_STR */) {
				const sk = ev[1];
				const text = sliceInput(ev[2], ev[3]);
				ei++;
				switch (sk) {
					case SK_InlineCode:
						inlines.push({ type: 'INLINE_CODE', value: plain(text) });
						break;
					case SK_MentionUser:
						inlines.push({ type: 'MENTION_USER', value: plain(text) });
						break;
					case SK_MentionChannel:
						inlines.push({ type: 'MENTION_CHANNEL', value: plain(text) });
						break;
					case SK_InlineKatex:
						inlines.push({ type: 'INLINE_KATEX', value: text });
						break;
					case SK_Color:
						inlines.push({ type: 'COLOR', value: { r: 0, g: 0, b: 0, a: 255 }, raw: text });
						break;
					default:
						inlines.push(plain(text));
				}
				continue;
			}

			if (tag === 5 /* LEAF_EMOJI */) {
				inlines.push({
					type: 'EMOJI',
					value: plain(readStr(ev[1], ev[2])),
					shortCode: readStr(ev[3], ev[4]),
				});
				ei++;
				continue;
			}

			if (tag === 6 /* LEAF_UNICODE_EMOJI */) {
				inlines.push({ type: 'EMOJI', unicode: readStr(ev[1], ev[2]) });
				ei++;
				continue;
			}

			if (tag === 2 /* FINISH */) {
				return inlines;
			}

			ei++;
		}
		return inlines;
	}

	function collectListItems(parentSk: number, ordered: boolean) {
		const items = [];
		while (ei < events.length) {
			const ev = events[ei];
			if (ev[0] === 2 && ev[1] === parentSk) break;

			if (ev[0] === 1 && ev[1] === SK_ListItem) {
				ei++;
				let number;
				const numberEvent = events[ei];
				if (ordered && ei < events.length && numberEvent[0] === 9) {
					number = parseInt(readStr(numberEvent[1], numberEvent[2]));
					ei++;
				}
				const nestedLines = collectNestedLines(SK_ListItem);
				const inlines = reducePlainTexts(collectInlines(SK_ListItem));
				const nestedResult = nestedLines.length > 0 ? applyNestedLists(nestedLines) : undefined;
				const item: ListItem = { type: 'LIST_ITEM', value: inlines };
				if (number !== undefined) item.number = number;
				if (nestedResult) item.nested = nestedResult;
				items.push(item);
				continue;
			}
			ei++;
		}
		return items;
	}

	// Top-level nodes
	const nodes: Block[] = [];

	while (ei < events.length) {
		const ev = events[ei];
		const tag = ev[0];

		if (tag === 1 /* START */) {
			const sk = ev[1];
			ei++;

			if (sk === SK_Code) {
				let language = null;
				const lines: CodeLine[] = [];
				while (ei < events.length) {
					const e = events[ei];
					if (e[0] === 2 && e[1] === SK_Code) {
						ei++;
						break;
					}
					if (e[0] === 9 && language === null) {
						language = readStr(e[1], e[2]);
					}
					if (e[0] === 4 && e[1] === SK_CodeLine) {
						lines.push({ type: 'CODE_LINE', value: plain(sliceInput(e[2], e[3])) });
					}
					ei++;
				}
				if (language === null && lines.length > 0) language = 'none';
				nodes.push({ type: 'CODE', value: lines, language });
				continue;
			}

			if (sk === SK_OrderedList) {
				const items = collectListItems(SK_OrderedList, true);
				ei++; // consume Finish
				nodes.push({ type: 'ORDERED_LIST', value: items });
				continue;
			}
			if (sk === SK_UnorderedList) {
				const items = collectListItems(SK_UnorderedList, false);
				ei++; // consume Finish
				nodes.push({ type: 'UNORDERED_LIST', value: items });
				continue;
			}
			if (sk === SK_Tasks) {
				const items: Task[] = [];
				while (ei < events.length) {
					const e = events[ei];
					if (e[0] === 2 && e[1] === SK_Tasks) {
						ei++;
						break;
					}
					if (e[0] === 1 && e[1] === SK_TaskItem) {
						ei++;
						let checked = false;
						if (ei < events.length && events[ei][0] === 10) {
							checked = events[ei][1] !== 0;
							ei++;
						}
						const inlines = reducePlainTexts(collectInlines(SK_TaskItem));
						items.push({ type: 'TASK', status: checked, value: inlines });
						continue;
					}
					ei++;
				}
				nodes.push({ type: 'TASKS', value: items });
				continue;
			}

			if (sk === SK_Heading) {
				let level = 1;
				const levelEvent = events[ei];
				if (ei < events.length && levelEvent[0] === 10) {
					level = levelEvent[1];
					ei++;
				}
				const inlines = collectInlines(SK_Heading);
				nodes.push({ type: 'HEADING', value: reducePlainTexts(inlines), level });
				continue;
			}

			const inlines = collectInlines(sk);
			const reduced = reducePlainTexts(inlines);

			switch (sk) {
				case SK_Paragraph:
					nodes.push({ type: 'PARAGRAPH', value: reduced });
					break;
				case SK_BigEmoji:
					nodes.push({ type: 'BIG_EMOJI', value: reduced });
					break;
				case SK_Quote:
					nodes.push({ type: 'QUOTE', value: [{ type: 'PARAGRAPH', value: reduced }] });
					break;
				case SK_SpoilerBlock:
					nodes.push({ type: 'SPOILER_BLOCK', value: [{ type: 'PARAGRAPH', value: reduced }] });
					break;
				case SK_Katex: {
					const katexValue = reduced.length > 0 && reduced[0].type === 'PLAIN_TEXT' ? reduced[0].value : '';
					nodes.push({ type: 'KATEX', value: katexValue });
					break;
				}
				case SK_Table: {
					// Table events: TableRow > TableCell > inlines
					// Already collected as flat inlines, need proper structure
					nodes.push({ type: 'PARAGRAPH', value: reduced });
					break;
				}
				default:
					nodes.push({ type: 'PARAGRAPH', value: reduced });
			}
			continue;
		}

		if (tag === 7 /* LEAF_LINEBREAK */) {
			nodes.push({ type: 'LINE_BREAK' });
			ei++;
			continue;
		}

		if (tag === 8 /* LEAF_HR */) {
			nodes.push({ type: 'HORIZONTAL_RULE' });
			ei++;
			continue;
		}

		if (tag === 3 /* LEAF_TEXT */) {
			nodes.push({ type: 'PARAGRAPH', value: [plain(sliceInput(ev[1], ev[2]))] });
			ei++;
			continue;
		}

		// BigEmoji detection at top level (consecutive emoji events)
		if (tag === 5 || tag === 6) {
			const emojiValues: Emoji[] = [];
			while (ei < events.length) {
				const e = events[ei];
				if (e[0] === 5) {
					emojiValues.push({ type: 'EMOJI', value: plain(readStr(e[1], e[2])), shortCode: readStr(e[3], e[4]) });
					ei++;
				} else if (e[0] === 6) {
					emojiValues.push({ type: 'EMOJI', unicode: readStr(e[1], e[2]) });
					ei++;
				} else if (e[0] === 3) {
					const text = sliceInput(e[1], e[2]);
					if (text.trim() === '') {
						ei++;
					} else break;
				} else break;
			}
			nodes.push({ type: 'BIG_EMOJI', value: emojiValues });
			continue;
		}

		ei++;
	}

	return nodes.length === 0 ? [{ type: 'PARAGRAPH', value: [plain('')] }] : nodes;
}

export = { decode };
