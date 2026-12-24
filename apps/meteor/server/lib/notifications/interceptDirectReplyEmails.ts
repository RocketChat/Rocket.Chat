import POP3Lib from '@rocket.chat/poplib';
import { simpleParser } from 'mailparser';

import { IMAPInterceptor } from '../../email/IMAPInterceptor';
import { settings } from '../../settings';
import { processDirectEmail } from './processDirectEmail';

type IMAPInterceptorArgs = ConstructorParameters<typeof IMAPInterceptor>;

export class DirectReplyIMAPInterceptor extends IMAPInterceptor {
	constructor() {
		const config = {
			user: settings.get<string>('Direct_Reply_Username'),
			password: settings.get<string>('Direct_Reply_Password'),
			host: settings.get<string>('Direct_Reply_Host'),
			port: settings.get<number>('Direct_Reply_Port'),
			debug: settings.get('Direct_Reply_Debug') ? console.log : undefined,
			tls: !settings.get('Direct_Reply_IgnoreTLS'),
		};

		super(
			config,
			{ deleteAfterRead: settings.get<boolean>('Direct_Reply_Delete') } as IMAPInterceptorArgs[1],
			undefined as unknown as IMAPInterceptorArgs[2],
		);

		this.on('email', (email) => void processDirectEmail(email));
	}
}

class POP3Intercepter {
	private pop3: POP3Lib;

	private totalMsgCount = 0;

	private currentMsgCount = 0;

	constructor() {
		this.pop3 = new POP3Lib(settings.get<number>('Direct_Reply_Port'), settings.get<string>('Direct_Reply_Host'), {
			enabletls: !settings.get('Direct_Reply_IgnoreTLS'),
			// debug: settings.get('Direct_Reply_Debug') ? console.log : false,
			debug: console.log,
		});

		this.pop3.on('connect', () => {
			console.log('Pop connect');
			this.pop3.login(settings.get<string>('Direct_Reply_Username'), settings.get<string>('Direct_Reply_Password'));
		});

		this.pop3.on('login', (status) => {
			if (!status) {
				return console.log('Unable to Log-in ....');
			}
			console.log('Pop logged');
			// run on start
			this.pop3.list();
		});

		// on getting list of all emails
		this.pop3.on('list', (status, msgcount) => {
			if (!status) {
				console.log('Cannot Get Emails ....');
			}
			if (msgcount === 0) {
				return this.pop3.quit();
			}

			this.totalMsgCount = msgcount;
			this.currentMsgCount = 1;
			// Retrieve email
			this.pop3.retr(this.currentMsgCount);
		});

		// on retrieved email
		this.pop3.on('retr', (status, msgnumber, data) => {
			if (!status || data === null) {
				return console.log('Cannot Retrieve Message ....');
			}

			// parse raw email data to  JSON object
			simpleParser(Buffer.from(data, 'latin1'), (_err, mail) => {
				void processDirectEmail(mail);
			});

			this.currentMsgCount += 1;

			// delete email
			this.pop3.dele(msgnumber);
		});

		// on email deleted
		this.pop3.on('dele', (status) => {
			if (!status) {
				return console.log('Cannot Delete Message....');
			}

			// get next email
			if (this.currentMsgCount <= this.totalMsgCount) {
				return this.pop3.retr(this.currentMsgCount);
			}

			// parsed all messages.. so quitting
			this.pop3.quit();
		});

		// invalid server state
		this.pop3.on('invalid-state', (cmd) => {
			console.log(`Invalid state. You tried calling ${cmd}`);
		});

		this.pop3.on('error', (cmd) => {
			console.log(`error state. You tried calling ${cmd}`);
		});

		// locked => command already running, not finished yet
		this.pop3.on('locked', (cmd) => {
			console.log(`Current command has not finished yet. You tried calling ${cmd}`);
		});
	}
}

export class POP3Helper {
	private running: NodeJS.Timeout | false = false;

	POP3: POP3Intercepter;

	constructor(private readonly frequency: number) {
		this.POP3 = new POP3Intercepter();
	}

	isActive() {
		return this.running;
	}

	start() {
		this.log('POP3 started');
		this.running = setInterval(
			() => {
				// get new emails and process
				this.POP3 = new POP3Intercepter();
			},
			Math.max(this.frequency * 60 * 1000, 2 * 60 * 1000),
		);
	}

	log(...args: unknown[]) {
		console.log(...args);
	}

	stop(callback?: () => void) {
		this.log('POP3 stop called');
		if (this.running) {
			clearInterval(this.running);
		}
		callback?.();
		this.log('POP3 stopped');
	}
}
