import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class IntegrationPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const t = this.gettext.bind(this);
        const snowfall = new Adw.PreferencesPage({
            name: 'snowfall',
            title: t('Snowfall'),
            icon_name: 'weather-snow-symbolic',
        });
        window.add(snowfall);
        this.fillSnowfallPage(window, snowfall, this.getSettings(), t);
    }

    fillSnowfallPage(window, page, settings, t) {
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
            const integer = Number.isInteger(step);
            const read = () => integer ? settings.get_int(key) : settings.get_double(key);
            const adjustment = new Gtk.Adjustment({lower, upper, step_increment: step, value: read()});
            const row = new Adw.SpinRow({title, adjustment, digits: integer ? 0 : 1});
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
            description: t('Use the format <Super><Alt>s and apply the change with the button on the right.'),
        });
        page.add(shortcuts);
        addShortcut(shortcuts, 'toggle-shortcut', t('Toggle snow on/off'));
        addShortcut(shortcuts, 'clear-shortcut', t('Sweep away all snow'));
        window.connect('close-request', () => {
            for (const id of subscriptions.splice(0))
                settings.disconnect(id);
            return false;
        });
    }
}
