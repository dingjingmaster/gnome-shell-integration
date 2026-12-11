import {ExtensionState} from 'resource:///org/gnome/shell/misc/extensionUtils.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {DesktopIconsEngine} from './desktop-icons/engine.js';

const conflicts = new Set([
    'ding@rastersoft.com',
    'desktop-icons@csoriano',
    'gtk4-ding@smedius.gitlab.com',
    'desktopicons-neo@darkdemon',
]);

export class DesktopIcons {
    constructor(settings, path, openPreferences) {
        this.settings = settings;
        this.path = path;
        this.openPreferences = openPreferences;
        this.engine = null;
        this.enabledChanged = settings.connect('changed::enabled', () => this.sync());
        this.conflictChanged = Main.extensionManager.connect('extension-state-changed', (_manager, extension) => {
            if (conflicts.has(extension.uuid))
                this.sync();
        });
        this.sync();
    }

    sync() {
        const conflict = [...conflicts].some(uuid => {
            const state = Main.extensionManager.lookup(uuid)?.state;
            return [ExtensionState.ACTIVE, ExtensionState.ACTIVATING, ExtensionState.DEACTIVATING].includes(state);
        });
        if (this.settings.get_boolean('enabled') && !conflict) {
            if (!this.engine) {
                this.engine = new DesktopIconsEngine(this.path, this.openPreferences);
                this.engine.enable();
            }
        } else {
            this.stop();
        }
    }

    stop() {
        if (!this.engine)
            return;
        this.engine.disable();
        this.engine = null;
    }

    destroy() {
        this.settings.disconnect(this.enabledChanged);
        Main.extensionManager.disconnect(this.conflictChanged);
        this.stop();
    }
}
