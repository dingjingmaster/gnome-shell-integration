import {ExtensionState} from 'resource:///org/gnome/shell/misc/extensionUtils.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import EffectManager from './ripple/core/effect/effect_manager.js';
import LockscreenModule from './ripple/core/modules/lockscreen_module.js';
import PopupModule from './ripple/core/modules/popup_module.js';
import PreviewModule from './ripple/core/modules/preview_module.js';
import WallpaperModule from './ripple/core/modules/wallpaper_module.js';
import {BatteryWatcher} from './ripple/helpers/battery_watcher.js';
import {removeFromEffectLists, renameInEffectLists} from './ripple/utils/effect_lists.js';
import {getDefaultsPath, getEffectsPath} from './ripple/utils/paths.js';

const originalUuid = 'ripple@nick-redwill';

export class Ripple {
    constructor(settings, extensionPath, gettext) {
        this.settings = settings;
        this.extensionPath = extensionPath;
        this.gettext = gettext;
        this.settingsChanged = settings.connect('changed::ripple-enabled', () => this.sync());
        this.originalChanged = Main.extensionManager.connect('extension-state-changed', (_manager, extension) => {
            if (extension.uuid === originalUuid)
                this.sync();
        });
        this.sync();
    }

    sync() {
        const state = Main.extensionManager.lookup(originalUuid)?.state;
        const active = this.settings.get_boolean('ripple-enabled') &&
            ![ExtensionState.ACTIVE, ExtensionState.ACTIVATING, ExtensionState.DEACTIVATING].includes(state);

        if (active && !this.manager)
            this.start();
        else if (!active && this.manager)
            this.stop();
        this.settings.set_boolean('ripple-active', active);
    }

    start() {
        const manager = new EffectManager(getEffectsPath(), getDefaultsPath(this.extensionPath));
        manager.onDeleted = name => removeFromEffectLists(this.settings, name);
        manager.onRenamed = (oldName, newName) => renameInEffectLists(this.settings, oldName, newName);
        this.manager = manager;
        this.battery = new BatteryWatcher({});
        const onBattery = () => this.battery?.isOnBattery() ?? false;

        this.wallpaper = new WallpaperModule(manager, this.settings, onBattery);
        this.popup = new PopupModule(manager, this.settings, onBattery);
        this.lockscreen = new LockscreenModule(manager, this.settings, onBattery);
        this.preview = new PreviewModule(manager, this.settings, this.gettext);

        manager.enable();
        this.lockscreen.enable();
        this.sessionChanged = Main.sessionMode.connect('updated', () => this.syncSession());
        this.syncSession();
    }

    syncSession() {
        const desktop = Main.sessionMode.currentMode !== 'unlock-dialog';
        if (desktop && !this.desktop) {
            this.wallpaper.enable();
            this.popup.enable();
            this.preview.enable();
        } else if (!desktop && this.desktop) {
            this.preview.disable();
            this.popup.disable();
            this.wallpaper.disable();
        }
        this.desktop = desktop;
    }

    stop() {
        Main.sessionMode.disconnect(this.sessionChanged);
        if (this.desktop) {
            this.preview.disable();
            this.popup.disable();
            this.wallpaper.disable();
        }
        this.desktop = false;
        this.lockscreen.disable();
        this.manager.disable();
        this.battery.destroy();
        this.wallpaper = this.popup = this.lockscreen = this.preview = this.manager = this.battery = null;
    }

    destroy() {
        this.settings.disconnect(this.settingsChanged);
        Main.extensionManager.disconnect(this.originalChanged);
        if (this.manager)
            this.stop();
        this.settings.set_boolean('ripple-active', false);
    }
}
