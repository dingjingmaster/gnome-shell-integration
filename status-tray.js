import Gio from 'gi://Gio';

import {ExtensionState} from 'resource:///org/gnome/shell/misc/extensionUtils.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Tray} from './status-tray/tray.js';

const originalUuid = 'status-tray@keithvassallo.com';
const watcherName = 'org.kde.StatusNotifierWatcher';

export class StatusTray {
    constructor(settings, path) {
        this.settings = settings;
        this.path = path;
        this.tray = null;
        this.owner = undefined;
        this.enabledChanged = settings.connect('changed::enabled', () => this.sync());
        this.originalChanged = Main.extensionManager.connect('extension-state-changed', (_manager, extension) => {
            if (extension.uuid === originalUuid)
                this.sync();
        });
        this.watcherId = Gio.bus_watch_name_on_connection(
            Gio.DBus.session, watcherName, Gio.BusNameWatcherFlags.NONE,
            (_connection, _name, owner) => {
                this.owner = owner;
                this.sync();
            },
            () => {
                this.owner = null;
                this.sync();
            });
    }

    sync() {
        const state = Main.extensionManager.lookup(originalUuid)?.state;
        const originalActive = [ExtensionState.ACTIVE, ExtensionState.ACTIVATING,
            ExtensionState.DEACTIVATING].includes(state);
        const available = this.owner === null ||
            (this.tray && this.owner === Gio.DBus.session.get_unique_name());
        if (this.settings.get_boolean('enabled') && !originalActive && available) {
            if (!this.tray) {
                this.tray = new Tray(this.path);
                this.tray.enable(this.settings);
            }
        } else {
            this.stop();
        }
    }

    stop() {
        if (this.tray) {
            this.tray.disable();
            this.tray = null;
        }
    }

    destroy() {
        Gio.bus_unwatch_name(this.watcherId);
        Main.extensionManager.disconnect(this.originalChanged);
        this.settings.disconnect(this.enabledChanged);
        this.stop();
    }
}
