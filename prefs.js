import Adw from 'gi://Adw';
import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {desktopIconsSchema} from './desktop-icons/settings.js';
import {DURATION_STEP, MAX_DURATION, MIN_DURATION} from './ripple/constants.js';
import EffectStorage from './ripple/core/effect/effect_storage.js';
import {Keys as RippleKeys} from './ripple/enums.js';
import {getDefaultsPath, getEffectsPath} from './ripple/utils/paths.js';
import {fillTaskbarPage} from './simple-taskbar/prefs.js';
import {simpleTaskbarSchema} from './simple-taskbar/settings.js';
import {StatusTrayPreferences} from './status-tray/prefs.js';
import {statusTraySchema} from './status-tray/settings.js';

export default class IntegrationPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const t = this.gettext.bind(this);
        const snowfall = new Adw.PreferencesPage({
            name: 'snowfall',
            title: t('Snowfall'),
            icon_name: 'weather-snow-symbolic',
        });
        window.add(snowfall);
        const settings = this.getSettings();
        this.fillSnowfallPage(window, snowfall, settings, t);

        const compiz = new Adw.PreferencesPage({
            name: 'compiz',
            title: t('Compiz Window Effects'),
            icon_name: 'preferences-desktop-display-symbolic',
        });
        window.add(compiz);
        this.fillCompizPage(window, compiz, settings, t);

        const bing = new Adw.PreferencesPage({
            name: 'bing',
            title: t('Bing Wallpaper'),
            icon_name: 'preferences-desktop-wallpaper-symbolic',
        });
        window.add(bing);
        this.fillBingPage(window, bing, settings, t);

        const ripple = new Adw.PreferencesPage({
            name: 'ripple',
            title: t('Ripple'),
            icon_name: 'preferences-desktop-effects-symbolic',
        });
        window.add(ripple);
        this.fillRipplePage(window, ripple, settings, t);

        const tray = new Adw.PreferencesPage({
            name: 'status-tray',
            title: t('Status Tray'),
            icon_name: 'view-more-symbolic',
        });
        window.add(tray);
        new StatusTrayPreferences().fillPage(window, tray, this.getSettings(statusTraySchema));

        const taskbar = new Adw.PreferencesPage({
            name: 'simple-taskbar',
            title: t('Simple Taskbar'),
            icon_name: 'preferences-desktop-appearance-symbolic',
        });
        window.add(taskbar);
        fillTaskbarPage(window, taskbar, () => this.getSettings(simpleTaskbarSchema),
            this.dir.get_child('simple-taskbar').get_path(), t);

        const desktopIcons = new Adw.PreferencesPage({
            name: 'desktop-icons',
            title: t('Desktop Icons'),
            icon_name: 'user-desktop-symbolic',
        });
        window.add(desktopIcons);
        this.fillDesktopIconsPage(window, desktopIcons, this.getSettings(desktopIconsSchema), t);
    }

    pageControls(window, page, settings) {
        const subscriptions = [];
        const group = title => {
            const result = new Adw.PreferencesGroup({title});
            page.add(result);
            return result;
        };
        const addSwitch = (section, key, title) => {
            const row = new Adw.SwitchRow({title});
            settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
            section.add(row);
        };
        const addNumber = (section, key, title, lower, upper, step) => {
            const integer = settings.get_value(key).get_type_string() === 'i';
            const read = () => integer ? settings.get_int(key) : settings.get_double(key);
            const adjustment = new Gtk.Adjustment({lower, upper, step_increment: step, value: read()});
            const row = new Adw.SpinRow({title, adjustment, digits: Number.isInteger(step) ? 0 : 1});
            row.connect('notify::value', () => {
                const value = row.value;
                if (integer)
                    settings.set_int(key, Math.round(value));
                else
                    settings.set_double(key, value);
            });
            subscriptions.push(settings.connect(`changed::${key}`, () => { row.value = read(); }));
            section.add(row);
        };
        window.connect('close-request', () => {
            for (const id of subscriptions.splice(0))
                settings.disconnect(id);
            return false;
        });
        return {group, addSwitch, addNumber, subscriptions};
    }

    fillSnowfallPage(window, page, settings, t) {
        const {group, addSwitch, addNumber, subscriptions} = this.pageControls(window, page, settings);
        const addShortcut = (section, key, title) => {
            const row = new Adw.EntryRow({title, text: settings.get_strv(key)[0] ?? '', show_apply_button: true});
            row.connect('apply', () => {
                const value = row.text.trim();
                settings.set_strv(key, value ? [value] : []);
            });
            section.add(row);
        };

        const fall = group(t('Snow'));
        addSwitch(fall, 'enabled', t('Snow enabled'));
        const levels = ['off', 'light', 'steady', 'heavy', 'variable'];
        const intensity = new Adw.ComboRow({
            title: t('Intensity'),
            model: Gtk.StringList.new([t('No snow'), t('Light'), t('Steady'), t('Heavy'), t('Variable')]),
            selected: levels.indexOf(settings.get_string('intensity')),
        });
        intensity.connect('notify::selected', () => settings.set_string('intensity', levels[intensity.selected]));
        subscriptions.push(settings.connect('changed::intensity', () => {
            intensity.selected = levels.indexOf(settings.get_string('intensity'));
        }));
        fall.add(intensity);
        addNumber(fall, 'density', t('Amount of snow'), 0.2, 3, 0.1);
        addNumber(fall, 'flake-size', t('Flake size'), 0.5, 2.5, 0.1);
        addNumber(fall, 'wind', t('Wind'), 0, 3, 0.1);

        const drifts = group(t('Accumulation'));
        addSwitch(drifts, 'accumulate', t('Accumulate drifts'));
        addNumber(drifts, 'accumulation-speed', t('Accumulation speed'), 0.2, 6, 0.1);
        addSwitch(drifts, 'melt', t('Melt'));
        addSwitch(drifts, 'ground-snow', t('Bottom of the screen'));
        addNumber(drifts, 'ground-depth', t('Ground drift height'), 4, 80, 1);
        addSwitch(drifts, 'window-snow', t('On windows'));
        addSwitch(drifts, 'dock-snow', t('On the dock / taskbar'));
        addNumber(drifts, 'ledge-depth', t('Window and dock drift height'), 3, 40, 1);

        const system = group(t('Behavior'));
        addSwitch(system, 'cursor-interaction', t('Cursor plows snow'));
        addSwitch(system, 'behind-windows', t('Snow behind windows'));
        addSwitch(system, 'hide-on-fullscreen', t('Hide in fullscreen apps'));
        addNumber(system, 'fps', t('Frame rate'), 15, 60, 5);
        addSwitch(system, 'show-indicator', t('Top bar icon'));

        const shortcuts = new Adw.PreferencesGroup({
            title: t('Keyboard shortcuts'),
            description: GLib.markup_escape_text(
                t('Use the format <Super><Alt>s and apply the change with the button on the right.'), -1),
        });
        page.add(shortcuts);
        addShortcut(shortcuts, 'toggle-shortcut', t('Toggle snow on/off'));
        addShortcut(shortcuts, 'clear-shortcut', t('Sweep away all snow'));
    }

    fillCompizPage(window, page, settings, t) {
        const {group, addSwitch, addNumber, subscriptions} = this.pageControls(window, page, settings);
        const behavior = group(t('Behavior'));
        addSwitch(behavior, 'compiz-enabled', t('Enable window effects'));
        addSwitch(behavior, 'compiz-maximize', t('Maximize and restore effect'));
        addSwitch(behavior, 'compiz-resize', t('Resize effect'));

        const tuning = group(t('Animation'));
        const keys = ['compiz-friction', 'compiz-spring', 'compiz-speed', 'compiz-mass'];
        const presets = [
            [1.5, 1.0, 6.0, 80.0],
            [3.5, 3.8, 12.0, 70.0],
            [5.0, 4.2, 15.0, 50.0],
            [7.0, 5.5, 19.0, 25.0],
        ];
        const labels = [t('Subtle'), t('Realistic'), t('Exaggerated'), t('Extreme'), t('Custom')];
        const preset = new Adw.ComboRow({title: t('Preset'), model: Gtk.StringList.new(labels)});
        const syncPreset = () => {
            const index = presets.findIndex(values => keys.every((key, i) => settings.get_double(key) === values[i]));
            preset.selected = index < 0 ? presets.length : index;
        };
        syncPreset();
        let applying = false;
        const selection = preset.connect('notify::selected', () => {
            const values = presets[preset.selected];
            if (!values)
                return;
            applying = true;
            keys.forEach((key, index) => settings.set_double(key, values[index]));
            applying = false;
        });
        for (const key of keys) {
            subscriptions.push(settings.connect(`changed::${key}`, () => {
                if (!applying) {
                    GObject.signal_handler_block(preset, selection);
                    syncPreset();
                    GObject.signal_handler_unblock(preset, selection);
                }
            }));
        }
        tuning.add(preset);
        addNumber(tuning, 'compiz-friction', t('Friction'), 1, 10, 0.1);
        addNumber(tuning, 'compiz-spring', t('Spring strength'), 1, 10, 0.1);
        addNumber(tuning, 'compiz-speed', t('Animation speed'), 2, 40, 0.1);
        addNumber(tuning, 'compiz-mass', t('Mass'), 20, 80, 1);
        addNumber(tuning, 'compiz-columns', t('Horizontal mesh divisions'), 3, 20, 1);
        addNumber(tuning, 'compiz-rows', t('Vertical mesh divisions'), 3, 20, 1);

        const reset = new Adw.ButtonRow({title: t('Reset window effect settings')});
        reset.connect('activated', () => {
            for (const key of [...keys, 'compiz-enabled', 'compiz-maximize', 'compiz-resize', 'compiz-columns', 'compiz-rows'])
                settings.reset(key);
        });
        tuning.add(reset);
    }
    fillBingPage(window, page, settings, t) {
        const {group, addSwitch, subscriptions} = this.pageControls(window, page, settings);
        const source = group(t('Wallpaper'));
        addSwitch(source, 'bing-enabled', t('Use Bing’s daily wallpaper'));

        const market = new Adw.EntryRow({
            title: t('Market code'),
            tooltip_text: t('For example, zh-CN or en-US. Leave empty for automatic selection.'),
            text: settings.get_string('bing-market'),
            show_apply_button: true,
        });
        market.connect('apply', () => {
            const value = market.text.trim();
            if (value && !/^[a-z]{2}-[a-z]{2}$/i.test(value)) {
                market.add_css_class('error');
                return;
            }
            market.remove_css_class('error');
            const code = value ? `${value.slice(0, 2).toLowerCase()}-${value.slice(3).toUpperCase()}` : '';
            settings.set_string('bing-market', code);
            market.text = code;
        });
        source.add(market);

        const resolutions = ['UHD', '1920x1080'];
        const resolution = new Adw.ComboRow({
            title: t('Resolution'),
            model: Gtk.StringList.new([t('4K (UHD)'), t('Full HD (1920 × 1080)')]),
            selected: resolutions.indexOf(settings.get_string('bing-resolution')),
        });
        resolution.connect('notify::selected', () => {
            settings.set_string('bing-resolution', resolutions[resolution.selected]);
        });
        source.add(resolution);

        const current = new Adw.ActionRow({title: t('Current wallpaper'), use_markup: false});
        source.add(current);

        const refresh = new Adw.ButtonRow({title: t('Refresh now')});
        refresh.connect('activated', () => {
            settings.set_uint('bing-refresh', (settings.get_uint('bing-refresh') + 1) >>> 0);
        });
        source.add(refresh);

        const messages = {
            idle: t('Available when the extension is running'),
            off: t('Bing Wallpaper is off'),
            standby: t('The original Bing Wallpaper extension is active'),
            updating: t('Checking for a new wallpaper…'),
            failed: t('Could not update the wallpaper. The current image was kept.'),
        };
        const sync = () => {
            const status = settings.get_string('bing-status');
            current.subtitle = status === 'ready' ? settings.get_string('bing-attribution') : (messages[status] ?? '');
            refresh.sensitive = status === 'ready' || status === 'failed';
        };
        for (const key of ['bing-status', 'bing-attribution'])
            subscriptions.push(settings.connect(`changed::${key}`, sync));
        sync();
    }

    fillRipplePage(window, page, settings, t) {
        const {group, addSwitch, addNumber, subscriptions} = this.pageControls(window, page, settings);
        const general = group(t('Behavior'));
        addSwitch(general, 'ripple-enabled', t('Enable Ripple'));
        addSwitch(general, RippleKeys.DISABLE_ON_BATTERY, t('Disable effects on battery'));

        const duration = (section, key) =>
            addNumber(section, key, t('Duration (ms)'), MIN_DURATION, MAX_DURATION, DURATION_STEP);
        const sections = [
            [t('Wallpaper transition'), RippleKeys.WALLPAPER_ENABLED, RippleKeys.WALLPAPER_DURATION,
                RippleKeys.WALLPAPER_EFFECTS, RippleKeys.WALLPAPER_ANIMATE_NEW, t('Reveal the new wallpaper')],
            [t('Pop-up menus'), RippleKeys.POPUP_ENABLED, RippleKeys.POPUP_DURATION, RippleKeys.POPUP_EFFECTS],
            [t('Lock screen'), RippleKeys.LOCKSCREEN_ENABLED, RippleKeys.LOCKSCREEN_DURATION,
                RippleKeys.LOCKSCREEN_EFFECTS, RippleKeys.LOCKSCREEN_ANIMATE_UNLOCK, t('Animate on unlock')],
        ];
        const lists = sections.map(([title, enabledKey, durationKey, effectsKey, extraKey, extraTitle]) => {
            const section = group(title);
            addSwitch(section, enabledKey, t('Enable transition'));
            duration(section, durationKey);
            if (extraKey)
                addSwitch(section, extraKey, extraTitle);
            const list = new Adw.ExpanderRow({title: t('Effects'), subtitle: t('With none selected, choose from all effects')});
            section.add(list);
            return [list, effectsKey];
        });

        const preview = group(t('Preview'));
        duration(preview, RippleKeys.PREVIEW_DURATION);
        addSwitch(preview, RippleKeys.PREVIEW_OUTLINE, t('Show effect outline'));
        const selection = new Adw.ComboRow({title: t('Preview effect')});
        const play = new Adw.ButtonRow({title: t('Play preview'), sensitive: false});
        preview.add(selection);
        preview.add(play);

        const labels = new Map([
            ['burn', t('Burn')], ['dissolve', t('Dissolve')], ['glitch', t('Glitch')],
            ['iris', t('Iris')], ['melt', t('Melt (transition)')], ['page curl', t('Page curl')],
            ['ripple', t('Ripple')], ['tiles', t('Tiles')], ['wipe left', t('Wipe left')],
            ['zoom blur', t('Zoom blur')],
        ]);
        const storage = new EffectStorage(getEffectsPath(), getDefaultsPath(this.path));
        let closed = false;
        window.connect('close-request', () => {
            closed = true;
            storage.stopWatching();
            return false;
        });
        storage.load().then(() => {
            if (closed)
                return;
            const names = storage.list().map(effect => effect.name);
            for (const [list, key] of lists) {
                for (const name of names) {
                    const row = new Adw.SwitchRow({title: labels.get(name) ?? name, use_markup: false});
                    row.active = settings.get_strv(key).includes(name);
                    const id = row.connect('notify::active', () => {
                        const selected = new Set(settings.get_strv(key));
                        if (row.active)
                            selected.add(name);
                        else
                            selected.delete(name);
                        settings.set_strv(key, [...selected]);
                    });
                    subscriptions.push(settings.connect(`changed::${key}`, () => {
                        GObject.signal_handler_block(row, id);
                        row.active = settings.get_strv(key).includes(name);
                        GObject.signal_handler_unblock(row, id);
                    }));
                    list.add_row(row);
                }
            }
            selection.model = Gtk.StringList.new(names.map(name => labels.get(name) ?? name));
            const syncPreview = () => {
                play.sensitive = !!names[selection.selected] && settings.get_boolean('ripple-active');
            };
            selection.connect('notify::selected', syncPreview);
            subscriptions.push(settings.connect('changed::ripple-active', syncPreview));
            syncPreview();
            play.connect('activated', () => {
                const name = names[selection.selected];
                if (name && settings.get_boolean('ripple-active'))
                    settings.set_string(RippleKeys.PREVIEW_NAME, name);
            });
        }).catch(error => {
            if (!closed)
                console.warn(`Ripple: ${error.message}`);
        });
    }

    fillDesktopIconsPage(window, page, settings, t) {
        const {group, addSwitch, subscriptions} = this.pageControls(window, page, settings);
        const choose = (section, source, key, title, choices) => {
            const values = choices.map(([value]) => value);
            const row = new Adw.ComboRow({
                title,
                model: Gtk.StringList.new(choices.map(([, label]) => label)),
                selected: values.indexOf(source.get_string(key)),
            });
            row.connect('notify::selected', () => {
                const value = values[row.selected];
                if (value && source.get_string(key) !== value)
                    source.set_string(key, value);
            });
            const id = source.connect(`changed::${key}`, () => {
                row.selected = values.indexOf(source.get_string(key));
            });
            if (source === settings)
                subscriptions.push(id);
            else
                window.connect('close-request', () => { source.disconnect(id); return false; });
            section.add(row);
        };

        const appearance = group(t('Icons'));
        addSwitch(appearance, 'enabled', t('Enable Desktop Icons'));
        choose(appearance, settings, 'icon-size', t('Icon size'), [
            ['tiny', t('Tiny')], ['small', t('Small')], ['standard', t('Standard')], ['large', t('Large')],
        ]);
        addSwitch(appearance, 'show-home', t('Show Home folder'));
        addSwitch(appearance, 'show-trash', t('Show Trash'));
        addSwitch(appearance, 'show-volumes', t('Show external drives'));
        addSwitch(appearance, 'show-network-volumes', t('Show mounted network drives'));
        addSwitch(appearance, 'show-link-emblem', t('Show symbolic link emblems'));
        addSwitch(appearance, 'dark-text-in-labels', t('Use dark icon labels'));

        const layout = group(t('Arrangement'));
        choose(layout, settings, 'start-corner', t('Starting corner'), [
            ['top-left', t('Top left')], ['top-right', t('Top right')],
            ['bottom-left', t('Bottom left')], ['bottom-right', t('Bottom right')],
        ]);
        addSwitch(layout, 'keep-arranged', t('Keep icons arranged'));
        choose(layout, settings, 'arrangeorder', t('Sort order'), [
            ['NAME', t('Name')], ['DESCENDINGNAME', t('Name descending')],
            ['MODIFIEDTIME', t('Modified time')], ['KIND', t('File type')], ['SIZE', t('File size')],
        ]);
        addSwitch(layout, 'keep-stacked', t('Stack files by type'));
        addSwitch(layout, 'sort-special-folders', t('Sort Home, Trash, and drives with other icons'));
        addSwitch(layout, 'add-volumes-opposite', t('Place drives on the opposite side'));
        addSwitch(layout, 'show-drop-place', t('Highlight the drop position'));

        const schemaSource = Gio.SettingsSchemaSource.get_default();
        const nautilus = schemaSource.lookup('org.gnome.nautilus.preferences', true);
        const fileChooser = schemaSource.lookup('org.gtk.Settings.FileChooser', true);
        if (nautilus || fileChooser) {
            const shared = group(t('Settings shared with Files'));
            if (nautilus) {
                const files = new Gio.Settings({settings_schema: nautilus});
                choose(shared, files, 'click-policy', t('Open files with'), [
                    ['single', t('Single click')], ['double', t('Double click')],
                ]);
                choose(shared, files, 'show-image-thumbnails', t('Show image thumbnails'), [
                    ['never', t('Never')], ['local-only', t('Local files only')], ['always', t('Always')],
                ]);
                const deleteRow = new Adw.SwitchRow({title: t('Show Delete Permanently')});
                files.bind('show-delete-permanently', deleteRow, 'active', Gio.SettingsBindFlags.DEFAULT);
                shared.add(deleteRow);
            }
            if (fileChooser) {
                const gtk = new Gio.Settings({settings_schema: fileChooser});
                const hidden = new Adw.SwitchRow({title: t('Show hidden files')});
                gtk.bind('show-hidden', hidden, 'active', Gio.SettingsBindFlags.DEFAULT);
                shared.add(hidden);
            }
        }

        const showRequestedPage = () => {
            if (settings.get_boolean('open-preferences')) {
                window.set_visible_page(page);
                settings.set_boolean('open-preferences', false);
            }
        };
        subscriptions.push(settings.connect('changed::open-preferences', showRequestedPage));
        showRequestedPage();
    }

}
