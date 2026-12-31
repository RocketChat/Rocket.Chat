import { savePendingEdit, takePendingEdit } from './editingStateStore';

describe('editingStateStore', () => {
	it('restores an unsaved edit for the same room', () => {
		savePendingEdit('room-a', undefined, { mid: 'msg-1', text: 'ping @erin2 about the design doc, due Friday' });

		expect(takePendingEdit('room-a')).toEqual({ mid: 'msg-1', text: 'ping @erin2 about the design doc, due Friday' });
	});

	it('does not leak an edit into another room or thread', () => {
		savePendingEdit('room-a', undefined, { mid: 'msg-1', text: 'edited' });

		expect(takePendingEdit('room-b')).toBeUndefined();
		expect(takePendingEdit('room-a', 'thread-1')).toBeUndefined();
		expect(takePendingEdit('room-a')).toEqual({ mid: 'msg-1', text: 'edited' });
	});

	it('restores an edit only once', () => {
		savePendingEdit('room-a', undefined, { mid: 'msg-1', text: 'edited' });

		expect(takePendingEdit('room-a')).toBeDefined();
		expect(takePendingEdit('room-a')).toBeUndefined();
	});
});
