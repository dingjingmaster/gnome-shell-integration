import St from 'gi://St';

import {ExtensionState} from 'resource:///org/gnome/shell/misc/extensionUtils.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const conflicts = new Set([
    'simple-taskbar@sultech',
    'dash-to-panel@jderose9.github.com',
    'dash-to-dock@micxgx.gmail.com',
    'ubuntu-dock@ubuntu.com',
    'window-list@gnome-shell-extensions.gcampax.github.com',
]);

export class SimpleTaskbar {
    constructor(dir, createSettings, openPreferences) {
        this.settings = createSettings();
        this.dir = dir;
        this.createSettings = createSettings;
        this.openPreferences = openPreferences;
        this.engine = null;
        this.pendingStart = null;
        this.stylesheet = dir.get_child('stylesheet.css');
        this.enabledChanged = this.settings.connect('changed::integration-enabled', () => this.sync());
        this.conflictChanged = Main.extensionManager.connect('extension-state-changed', (_manager, extension) => {
            if (conflicts.has(extension.uuid))
                this.sync();
        });
        this.sync();
    }

    sync() {
        const activeConflict = [...conflicts].some(uuid => {
            const state = Main.extensionManager.lookup(uuid)?.state;
            return [ExtensionState.ACTIVE, ExtensionState.ACTIVATING, ExtensionState.DEACTIVATING].includes(state);
        });
        const enabled = this.settings.get_boolean('integration-enabled') && !activeConflict;
        if (enabled) {
            if (!this.engine && !this.pendingStart)
                void this.start();
        } else {
            this.stop();
        }
    }

    async start() {
        const pending = {};
        this.pendingStart = pending;
        try {
            const {TaskbarEngine} = await import('./simple-taskbar/engine.js');
            if (this.pendingStart !== pending)
                return;

            const theme = St.ThemeContext.get_for_stage(global.stage).get_theme();
            theme.load_stylesheet(this.stylesheet);
            this.engine = new TaskbarEngine(this.dir, this.createSettings, this.openPreferences);
            try {
                this.engine.enable();
            } catch (error) {
                this.stop();
                throw error;
            }
        } catch (error) {
            console.error(`Simple Taskbar: ${error.stack ?? error.message}`);
        } finally {
            if (this.pendingStart === pending)
                this.pendingStart = null;
        }
    }

    stop() {
        this.pendingStart = null;
        if (!this.engine)
            return;
        try {
            this.engine.disable();
        } finally {
            St.ThemeContext.get_for_stage(global.stage).get_theme().unload_stylesheet(this.stylesheet);
            this.engine = null;
        }
    }

    destroy() {
        this.settings.disconnect(this.enabledChanged);
        Main.extensionManager.disconnect(this.conflictChanged);
        this.stop();
    }
}
