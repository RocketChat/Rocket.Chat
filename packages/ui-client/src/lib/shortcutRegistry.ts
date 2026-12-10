import { Emitter } from '@rocket.chat/emitter';
import { createKeybindingsHandler } from 'tinykeys';

export type ShortcutScope = 'workspace' | 'conference' | 'global';

/** When a shortcut answers: as its key goes down, or as it comes back up. */
export type ShortcutEvent = 'keydown' | 'keyup';

export type ShortcutEntry = {
	id: string;
	key: string;
	/** Defaults to `keydown`. */
	event?: ShortcutEvent;
	handler: (event: KeyboardEvent) => void;
	scope: ShortcutScope;
	label?: string;
	descriptionKey?: string;
	category?: string;
	ignoreInputs: boolean;
	/** Stands behind every other shortcut: it answers a press only when none of them matched it. */
	fallback?: boolean;
};

export type ShortcutSnapshot = {
	entries: ShortcutEntry[];
	activeScope: ShortcutScope;
};

const shouldIgnoreKeyStroke = (target: EventTarget | null): boolean => {
	if (!(target instanceof Element)) {
		return false;
	}

	if (target instanceof HTMLElement && target.isContentEditable) {
		return true;
	}

	const { tagName } = target;
	if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
		return true;
	}

	return target.closest('dialog[open]') !== null;
};

const SHORTCUT_EVENTS: ShortcutEvent[] = ['keydown', 'keyup'];

class ShortcutRegistry extends Emitter<{ update: void }> {
	private entries = new Map<string, ShortcutEntry>();

	private scopeStack: ShortcutScope[] = ['workspace'];

	private unbindTinykeys: (() => void) | null = null;

	private version = 0;

	private rebindScheduled = false;

	private snapshot: ShortcutSnapshot = { entries: [], activeScope: 'workspace' };

	get activeScope(): ShortcutScope {
		return this.scopeStack[this.scopeStack.length - 1];
	}

	registerShortcut(entry: Omit<ShortcutEntry, 'id'>): () => void {
		const id = `${entry.key}:${entry.scope}:${++this.version}`;
		this.entries.set(id, { ...entry, id });
		this.update();

		return () => {
			if (this.entries.delete(id)) {
				this.update();
			}
		};
	}

	pushScope(scope: ShortcutScope): () => void {
		this.scopeStack.push(scope);
		this.update();

		return () => {
			const index = this.scopeStack.lastIndexOf(scope);
			if (index > 0) {
				this.scopeStack.splice(index, 1);
				this.update();
			}
		};
	}

	getActiveShortcuts(): ShortcutEntry[] {
		return this.snapshot.entries.filter(({ scope }) => scope === this.activeScope || scope === 'global');
	}

	getSnapshot = (): ShortcutSnapshot => this.snapshot;

	subscribe = (onStoreChange: () => void): (() => void) => this.on('update', onStoreChange);

	private update(): void {
		this.snapshot = { entries: Array.from(this.entries.values()), activeScope: this.activeScope };
		this.scheduleRebind();
		this.emit('update');
	}

	private scheduleRebind(): void {
		if (this.rebindScheduled) {
			return;
		}
		this.rebindScheduled = true;
		queueMicrotask(() => {
			this.rebindScheduled = false;
			this.rebind();
		});
	}

	private rebind(): void {
		this.unbindTinykeys?.();
		this.unbindTinykeys = null;

		const active = this.getActiveShortcuts();
		const unbind = SHORTCUT_EVENTS.map((type) =>
			this.bind(
				type,
				active.filter(({ event = 'keydown' }) => event === type),
			),
		);

		this.unbindTinykeys = () => unbind.forEach((fn) => fn());
	}

	private bind(type: ShortcutEvent, active: ShortcutEntry[]): () => void {
		const globalKeys = new Set(active.filter((e) => e.scope === 'global').map((e) => e.key));

		const bindings: Record<string, (event: KeyboardEvent) => void> = {};

		// One press runs one binding, the first that matches it, so fallbacks are bound last.
		const ordered = [...active.filter((e) => !e.fallback), ...active.filter((e) => e.fallback)];

		const ownedKeys = new Set<string>();

		for (const entry of ordered) {
			if (entry.scope !== 'global' && globalKeys.has(entry.key)) {
				continue;
			}
			// Spelled the same as an ordinary shortcut, the two would share a binding and both run.
			if (entry.fallback && ownedKeys.has(entry.key)) {
				continue;
			}
			if (!entry.fallback) {
				ownedKeys.add(entry.key);
			}
			const previous = bindings[entry.key];
			bindings[entry.key] = (event) => {
				previous?.(event);
				// A key coming up ends something, and that must not wait for a composition to end.
				if (event.isComposing && type === 'keydown') {
					return;
				}
				if (entry.ignoreInputs && shouldIgnoreKeyStroke(event.target)) {
					return;
				}
				entry.handler(event);
			};
		}

		if (Object.keys(bindings).length === 0) {
			return () => undefined;
		}

		const listener = createKeybindingsHandler(bindings, { ignore: () => false });
		if (type === 'keydown') {
			window.addEventListener(type, listener);
			return () => window.removeEventListener(type, listener);
		}

		// A key coming up ends something, so it is heard before a focused widget can keep the event to itself.
		window.addEventListener(type, listener, true);
		return () => window.removeEventListener(type, listener, true);
	}
}

export const shortcutRegistry = new ShortcutRegistry();
