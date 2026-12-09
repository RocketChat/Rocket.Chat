(function () {
	type Point = { x: number; y: number };
	type DragState = { dragOffset?: Point | null };
	type Listener = (data?: unknown) => unknown;
	type ReadyCallback = (this: typeof livechat) => void;
	type Dispatch = (callback: ReadyCallback) => void;
	type Bootstrap = { url?: string; _: { push(callback: ReadyCallback): void; forEach(dispatch: Dispatch): void } };
	type Client = Dispatch & { livechat: typeof livechat };
	const w = window as typeof window & {
		RocketChat?: Bootstrap | Client;
		initRocket?: string[];
		EventEmitter: new () => { on(event: string, listener: Listener): unknown; emit(event: string, data?: unknown): unknown };
	};
	const bootstrap = (w.RocketChat = w.RocketChat || { _: [] }) as Bootstrap;
	let widgetUrl: string | undefined;
	let widget: HTMLDivElement;
	let iframe: HTMLIFrameElement;
	let hookQueue: [action: string, params?: unknown][] = [];
	let ready = false;
	let smallScreen = false;
	let bodyStyle: string;
	let scrollPosition: number;

	const widgetWidth = '320px';
	const widgetHeightOpened = '350px';
	const widgetHeightClosed = '30px';

	const validCallbacks = ['chat-maximized', 'chat-minimized', 'chat-started', 'chat-ended', 'pre-chat-form-submit', 'offline-form-submit'];
	const callbacks = new w.EventEmitter();

	const registerCallback = (eventName: string, fn: Listener) => {
		if (validCallbacks.indexOf(eventName) === -1) {
			return false;
		}

		return callbacks.on(eventName, fn);
	};

	const emitCallback = (eventName: string, data?: unknown) => {
		if (typeof data !== 'undefined') {
			callbacks.emit(eventName, data);
		} else {
			callbacks.emit(eventName);
		}
	};

	// hooks
	const callHook = (action: string, params?: unknown) => {
		if (!ready) {
			return hookQueue.push([action, params]);
		}
		const data = {
			src: 'rocketchat',
			fn: action,
			args: params,
		};
		iframe.contentWindow!.postMessage(data, '*');
	};

	const closeWidget = () => {
		if (widget.dataset.state === 'closed') {
			return;
		}

		if (smallScreen) {
			document.body.style.cssText = bodyStyle;
			document.body.scrollTop = scrollPosition;
		}

		widget.dataset.state = 'closed';
		widget.style.height = widgetHeightClosed;
		widget.style.right = '50px';
		widget.style.bottom = '0px';
		callHook('widgetClosed');

		emitCallback('chat-minimized');
	};

	const openWidget = () => {
		if (widget.dataset.state === 'opened') {
			return;
		}

		if (smallScreen) {
			scrollPosition = document.body.scrollTop;
			bodyStyle = document.body.style.cssText;
			document.body.style.cssText += 'overflow: hidden; height: 100%; width: 100%; position: fixed; top:' + scrollPosition + 'px;';
		}

		widget.dataset.state = 'opened';
		widget.style.height = widgetHeightOpened;
		callHook('widgetOpened');
		document.querySelector<HTMLIFrameElement>('.rocketchat-widget iframe')!.focus();

		emitCallback('chat-maximized');
	};

	const api = {
		ready() {
			ready = true;
			if (hookQueue.length > 0) {
				hookQueue.forEach((hook) => callHook.apply(null, hook));
				hookQueue = [];
			}
		},
		toggleWindow() {
			if (widget.dataset.state === 'closed') {
				openWidget();
			} else {
				closeWidget();
			}
		},
		restoreWindow() {
			if (widget.dataset.state === 'closed') {
				openWidget();
			}
		},
		startDragWindow(this: DragState, offset: Point) {
			if (widget.dataset.state !== 'opened') {
				return;
			}
			this.dragOffset = offset;
		},
		stopDragWindow(this: DragState) {
			if (widget.dataset.state !== 'opened') {
				return;
			}
			this.dragOffset = null;
		},
		dragWindow(this: DragState, displacement: Point) {
			if (!this.dragOffset) {
				return;
			}

			const right = parseInt(widget.style.right.replace(/px$/, ''), 10);
			const bottom = parseInt(widget.style.bottom.replace(/px$/, ''), 10);
			widget.style.right = right - (displacement.x - this.dragOffset.x) + 'px';
			widget.style.bottom = bottom - (displacement.y - this.dragOffset.y) + 'px';
		},
		openPopout() {
			closeWidget();
			const popup = window.open(widgetUrl + '?mode=popout', 'livechat-popout', 'width=400, height=450, toolbars=no');
			popup!.focus();
		},
		openWidget() {
			openWidget();
		},
		removeWidget() {
			document.getElementsByTagName('body')[0].removeChild(widget);
		},
		callback(eventName: string, data?: unknown) {
			emitCallback(eventName, data);
		},
	};

	const pageVisited = (change: string) => {
		callHook('pageVisited', {
			change: change,
			location: JSON.parse(JSON.stringify(document.location)),
			title: document.title,
		});
	};

	const setCustomField = (key: string, value: unknown, overwrite = true) => {
		callHook('setCustomField', [key, value, overwrite]);
	};

	const setTheme = (theme: unknown) => {
		callHook('setTheme', theme);
	};

	const setDepartment = (department: string) => {
		callHook('setDepartment', department);
	};

	const setGuestToken = (token: string) => {
		callHook('setGuestToken', token);
	};

	const setGuestName = (name: string) => {
		callHook('setGuestName', name);
	};

	const setGuestEmail = (email: string) => {
		callHook('setGuestEmail', email);
	};

	const registerGuest = (guest: unknown) => {
		callHook('registerGuest', guest);
	};

	const clearDepartment = () => {
		callHook('clearDepartment');
	};

	const currentPage: { href: string | null; title: string | null } = {
		href: null,
		title: null,
	};
	const trackNavigation = () => {
		setInterval(function () {
			if (document.location.href !== currentPage.href) {
				pageVisited('url');
				currentPage.href = document.location.href;
			}
			if (document.title !== currentPage.title) {
				pageVisited('title');
				currentPage.title = document.title;
			}
		}, 800);
	};

	const init = (url?: string) => {
		if (!url) {
			return;
		}

		widgetUrl = url;

		const chatWidget = document.createElement('div');
		chatWidget.dataset.state = 'closed';
		chatWidget.className = 'rocketchat-widget';
		chatWidget.innerHTML =
			'<div class="rocketchat-container" style="width:100%;height:100%">' +
			'<iframe id="rocketchat-iframe" src="' +
			url +
			'" style="width:100%;height:100%;border:none;background-color:transparent" allowTransparency="true" allow="microphone; camera"></iframe> ' +
			'</div><div class="rocketchat-overlay"></div>';

		chatWidget.style.position = 'fixed';
		chatWidget.style.width = widgetWidth;
		chatWidget.style.height = widgetHeightClosed;
		chatWidget.style.borderTopLeftRadius = '5px';
		chatWidget.style.borderTopRightRadius = '5px';
		chatWidget.style.bottom = '0';
		chatWidget.style.right = '50px';
		chatWidget.style.zIndex = '12345';

		document.getElementsByTagName('body')[0].appendChild(chatWidget);

		widget = document.querySelector<HTMLDivElement>('.rocketchat-widget')!;
		iframe = document.getElementById('rocketchat-iframe') as HTMLIFrameElement;

		w.addEventListener(
			'message',
			function (msg: MessageEvent<{ src?: string; fn: keyof typeof api; args?: unknown }>) {
				if (typeof msg.data === 'object' && msg.data.src !== undefined && msg.data.src === 'rocketchat') {
					const action = api[msg.data.fn] as (...args: unknown[]) => void;
					if (typeof action === 'function') {
						const args = ([] as unknown[]).concat(msg.data.args || []);
						action.apply(null, args);
					}
				}
			},
			false,
		);

		const mediaqueryresponse = (mql: { matches: boolean }) => {
			if (mql.matches) {
				smallScreen = true;
				chatWidget.style.left = '0';
				chatWidget.style.right = '0';
				chatWidget.style.width = '100%';
			} else {
				chatWidget.style.left = 'auto';
				chatWidget.style.right = '50px';
				chatWidget.style.width = widgetWidth;
			}
		};

		const mql = window.matchMedia('screen and (max-device-width: 480px)');
		mediaqueryresponse(mql);
		mql.addListener(mediaqueryresponse);

		// track user navigation
		trackNavigation();
	};

	if (typeof w.initRocket !== 'undefined') {
		console.warn('initRocket is now deprecated. Please update the livechat code.');
		init(w.initRocket[0]);
	}

	if (typeof bootstrap.url !== 'undefined') {
		init(bootstrap.url);
	}

	const livechat = {
		// methods
		pageVisited,
		setCustomField,
		setTheme,
		setDepartment,
		clearDepartment,
		setGuestToken,
		setGuestName,
		setGuestEmail,
		registerGuest,

		// callbacks
		onChatMaximized(fn: Listener) {
			registerCallback('chat-maximized', fn);
		},
		onChatMinimized(fn: Listener) {
			registerCallback('chat-minimized', fn);
		},
		onChatStarted(fn: Listener) {
			registerCallback('chat-started', fn);
		},
		onChatEnded(fn: Listener) {
			registerCallback('chat-ended', fn);
		},
		onPrechatFormSubmit(fn: Listener) {
			registerCallback('pre-chat-form-submit', fn);
		},
		onOfflineFormSubmit(fn: Listener) {
			registerCallback('offline-form-submit', fn);
		},
	};

	const dispatch: Client = (callback) => {
		callback.call((w.RocketChat as Client).livechat);
	};
	w.RocketChat = bootstrap._.push = dispatch;
	dispatch.livechat = livechat;
	bootstrap._.forEach(dispatch);
})();
