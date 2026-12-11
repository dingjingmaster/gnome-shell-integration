import Meta from 'gi://Meta';

import {ExtensionState} from 'resource:///org/gnome/shell/misc/extensionUtils.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {ResizeEffect} from './compiz/resize.js';
import {WobblyEffect} from './compiz/wobbly.js';

const originalUuid = 'compiz-windows-effect@hermes83.github.com';
const effectName = 'integration-compiz-windows';
const moveOps = new Set([Meta.GrabOp.MOVING, Meta.GrabOp.MOVING_UNCONSTRAINED]);
const resizeOps = new Set([
    Meta.GrabOp.RESIZING_N, Meta.GrabOp.RESIZING_S,
    Meta.GrabOp.RESIZING_W, Meta.GrabOp.RESIZING_E,
    Meta.GrabOp.RESIZING_NW, Meta.GrabOp.RESIZING_NE,
    Meta.GrabOp.RESIZING_SW, Meta.GrabOp.RESIZING_SE,
]);

export class Compiz {
    constructor(settings) {
        this.settings = settings;
        const number = name => ({get: () => settings.get_double(`compiz-${name}`)});
        const tiles = name => ({get: () => settings.get_int(`compiz-${name}`)});
        this.effectSettings = {
            FRICTION: number('friction'),
            SPRING_K: number('spring'),
            SPEEDUP_FACTOR: number('speed'),
            MASS: number('mass'),
            X_TILES: tiles('columns'),
            Y_TILES: tiles('rows'),
        };
        this.signals = [];
        this.sizeChanges = new Map();

        this.settingsChanged = settings.connect('changed::compiz-enabled', () => this.sync());
        this.originalChanged = Main.extensionManager.connect('extension-state-changed', (_manager, extension) => {
            if (extension.uuid === originalUuid)
                this.sync();
        });
        this.sync();
    }

    sync() {
        const originalState = Main.extensionManager.lookup(originalUuid)?.state;
        const active = this.settings.get_boolean('compiz-enabled') &&
            originalState !== ExtensionState.ACTIVE && originalState !== ExtensionState.ACTIVATING &&
            originalState !== ExtensionState.DEACTIVATING;
        if (active && this.signals.length === 0)
            this.start();
        else if (!active && this.signals.length)
            this.stop();
    }

    start() {
        const connect = (object, signal, callback) => {
            this.signals.push([object, object.connect(signal, callback)]);
        };
        connect(global.display, 'grab-op-begin', (_display, window, op) => {
            const actor = window?.get_compositor_private();
            if (!actor)
                return;
            if (moveOps.has(op))
                this.apply(actor, WobblyEffect, 'move');
            else if (resizeOps.has(op) && this.settings.get_boolean('compiz-resize'))
                this.apply(actor, ResizeEffect, op);
        });
        connect(global.display, 'grab-op-end', (_display, window) => {
            const actor = window?.get_compositor_private();
            actor?.get_effect(effectName)?.on_end_event(actor);
        });
        connect(global.window_manager, 'size-change', (_wm, actor, op) => {
            if (op === Meta.SizeChange.MAXIMIZE || op === Meta.SizeChange.UNMAXIMIZE)
                this.sizeChanges.set(actor, op);
            else
                this.sizeChanges.delete(actor);
        });
        connect(global.window_manager, 'size-changed', (_wm, actor) => {
            const op = this.sizeChanges.get(actor);
            this.sizeChanges.delete(actor);
            if (!this.settings.get_boolean('compiz-maximize'))
                return;
            if (op === Meta.SizeChange.MAXIMIZE) {
                this.apply(actor, WobblyEffect, 'maximized');
            } else if (op === Meta.SizeChange.UNMAXIMIZE) {
                const moving = actor.get_effect(effectName)?.operationType === 'move';
                this.apply(actor, WobblyEffect, moving ? 'move' : 'unmaximized');
            }
        });
        connect(global.window_manager, 'destroy', (_wm, actor) => {
            this.sizeChanges.delete(actor);
            actor.get_effect(effectName)?.destroy();
        });
    }

    apply(actor, Effect, op) {
        actor.get_effect(effectName)?.destroy();
        actor.add_effect_with_name(effectName, new Effect({settingsData: this.effectSettings, op}));
    }

    stop() {
        for (const [object, id] of this.signals.splice(0))
            object.disconnect(id);
        this.sizeChanges.clear();
        for (const actor of global.get_window_actors())
            actor.get_effect(effectName)?.destroy();
    }

    destroy() {
        this.settings.disconnect(this.settingsChanged);
        Main.extensionManager.disconnect(this.originalChanged);
        this.stop();
    }
}
