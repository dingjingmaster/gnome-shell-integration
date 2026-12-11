import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Button} from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as Menu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {BingWallpaper} from './bing.js';
import {Compiz} from './compiz.js';
import {DesktopIcons} from './desktop-icons.js';
import {desktopIconsSchema} from './desktop-icons/settings.js';
import {Ripple} from './ripple.js';
import {Snow} from './snow.js';
import {SimpleTaskbar} from './simple-taskbar.js';
import {simpleTaskbarSchema} from './simple-taskbar/settings.js';
import {StatusTray} from './status-tray.js';
import {statusTraySchema} from './status-tray/settings.js';

const levels = ['off', 'light', 'steady', 'heavy', 'variable'];

export default class Integration extends Extension {
    enable() {
        this.settings = this.getSettings();
        this.ripple = new Ripple(this.settings, this.path, this.gettext.bind(this));
        this.sessionChanged = Main.sessionMode.connect('updated', () => this.syncSession());
        this.syncSession();
    }

    syncSession() {
        if (Main.sessionMode.currentMode === 'unlock-dialog') {
            if (this.snow)
                this.stopDesktop();
        } else if (!this.snow) {
            this.startDesktop();
        }
    }

    get DesktopIconsUsableArea() {
        return this.desktopIcons?.engine?.DesktopIconsUsableArea ?? null;
    }

    startDesktop() {
        const iconSettings = this.getSettings(desktopIconsSchema);
        this.desktopIcons = new DesktopIcons(iconSettings, this.dir.get_child('desktop-icons').get_path(), () => {
            iconSettings.set_boolean('open-preferences', true);
            this.openPreferences();
        });
        this.tray = new StatusTray(this.getSettings(statusTraySchema), this.dir.get_child('status-tray').get_path());
        this.taskbar = new SimpleTaskbar(this.dir.get_child('simple-taskbar'),
            () => this.getSettings(simpleTaskbarSchema), () => this.openTaskbarPreferences());
        this.compiz = new Compiz(this.settings);
        this.bing = new BingWallpaper(this.settings);
        this.snow = new Snow(this.settings, this.dir.get_child('snowflake.svg'));
        this.changed = this.settings.connect('changed', (_settings, key) => {
            if (key.startsWith('compiz-') || key.startsWith('bing-') || key.startsWith('ripple-'))
                return;
            if (key === 'clear-counter')
                this.snow.clear();
            this.snow.configure();
            this.syncIndicator();
        });
        this.syncIndicator();
        const modes = Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW;
        Main.wm.addKeybinding('toggle-shortcut', this.settings, Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
            modes, () => this.settings.set_boolean('enabled', !this.settings.get_boolean('enabled')));
        Main.wm.addKeybinding('clear-shortcut', this.settings, Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
            modes, () => this.snow.clear());
    }

    openTaskbarPreferences() {
        const settings = this.getSettings(simpleTaskbarSchema);
        if (!settings.get_string('target-prefs-page'))
            settings.set_string('target-prefs-page', 'taskbar');
        this.openPreferences();
    }

    syncIndicator() {
        if (!this.settings.get_boolean('show-indicator')) {
            this.indicator?.destroy();
            this.indicator = null;
            return;
        }
        if (!this.indicator)
            this.createIndicator();

        const enabled = this.settings.get_boolean('enabled');
        const intensity = this.settings.get_string('intensity');
        this.icon.opacity = enabled && intensity !== 'off' ? 255 : 120;
        for (const [key, item] of this.switches)
            item.setToggleState(this.settings.get_boolean(key));
        for (const [index, item] of this.intensities.entries())
            item.setOrnament(levels[index] === intensity ? Menu.Ornament.DOT : Menu.Ornament.NONE);
    }

    createIndicator() {
        const t = this.gettext.bind(this);
        this.indicator = new Button(0, t('Snowfall'));
        this.icon = new St.Icon({icon_name: 'weather-snow-symbolic', style_class: 'system-status-icon'});
        this.indicator.add_child(this.icon);
        const menu = this.indicator.menu;
        const addSwitch = (key, label) => {
            const item = new Menu.PopupSwitchMenuItem(label, this.settings.get_boolean(key));
            item.connect('toggled', (_item, active) => this.settings.set_boolean(key, active));
            this.switches.set(key, item);
            menu.addMenuItem(item);
        };
        this.switches = new Map();
        addSwitch('enabled', t('Snowfall'));
        const submenu = new Menu.PopupSubMenuMenuItem(t('Intensity'));
        menu.addMenuItem(submenu);
        const labels = [t('No snow'), t('Light'), t('Steady'), t('Heavy'), t('Variable')];
        this.intensities = labels.map((label, index) => {
            const item = new Menu.PopupMenuItem(label);
            item.connect('activate', () => {
                this.settings.set_string('intensity', levels[index]);
                if (index > 0)
                    this.settings.set_boolean('enabled', true);
            });
            submenu.menu.addMenuItem(item);
            return item;
        });
        addSwitch('accumulate', t('Accumulate drifts'));
        addSwitch('melt', t('Melt'));
        menu.addMenuItem(new Menu.PopupSeparatorMenuItem());
        menu.addAction(t('Sweep away all snow'), () => this.snow.clear());
        menu.addAction(t('Settings…'), () => this.openPreferences());
        Main.panel.addToStatusArea(this.uuid, this.indicator);
    }

    disable() {
        Main.sessionMode.disconnect(this.sessionChanged);
        if (this.snow)
            this.stopDesktop();
        this.ripple.destroy();
        this.ripple = this.settings = null;
    }

    stopDesktop() {
        Main.wm.removeKeybinding('toggle-shortcut');
        Main.wm.removeKeybinding('clear-shortcut');
        this.settings.disconnect(this.changed);
        this.indicator?.destroy();
        this.snow.destroy();
        this.compiz.destroy();
        this.bing.destroy();
        this.tray.destroy();
        this.taskbar.destroy();
        this.desktopIcons.destroy();
        this.desktopIcons = null;
        this.tray = this.taskbar = null;
        this.compiz = this.bing = null;
        this.indicator = this.icon = this.switches = this.intensities = this.snow = null;
    }
}
