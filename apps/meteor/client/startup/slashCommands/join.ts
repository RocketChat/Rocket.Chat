import { slashCommands } from '../../lib/slashCommand';

slashCommands.add({
	command: 'join',
	options: {
		description: 'Join_the_given_channel',
		params: '#channel',
		permission: 'view-c-room',
	},
	result(err, _result, params) {
		if ((err as { errorType?: string } | undefined)?.errorType === 'error-user-already-in-room' && params.userId) {
			params.cmd = 'open';
			params.msg.msg = params.msg.msg.replace('join', 'open');
			return void slashCommands.run({ command: 'open', params: params.params, message: params.msg, triggerId: '', userId: params.userId });
		}
	},
});
