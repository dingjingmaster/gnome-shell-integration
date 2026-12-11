import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { applyShader } from '../shader/transition.js';
import { PREVIEW_HEIGHT, PREVIEW_WIDTH } from '../../constants.js';
import { Keys } from '../../enums.js';
import { capitalizeWords } from '../../utils/format.js';
import { SHELL_VERSION } from '../../utils/shell_version.js';

const TAG = '_previewTimeline';

/** Shows a selected library effect on a preview popup. */
export default class PreviewModule {
    constructor(effectManager, settings, gettext) {
        this._effectManager = effectManager;
        this._settings = settings;
        this._gettext = gettext;
        this._popup = null;
    }

    enable() {
        // A request made while the extension was off
        this._settings.set_string(Keys.PREVIEW_NAME, '');
        this._changedId = this._settings.connect(
            `changed::${Keys.PREVIEW_NAME}`,
            () => this._onPreviewRequested(),
        );
    }

    disable() {
        this._settings.disconnect(this._changedId);
        this._changedId = 0;
        this._destroyPopup();
    }

    _onPreviewRequested() {
        const name = this._settings.get_string(Keys.PREVIEW_NAME);
        if (!name)
            return;

        this._settings.set_string(Keys.PREVIEW_NAME, '');
        const shader = this._effectManager.getPreviewShader(name, this._settings.get_boolean(Keys.PREVIEW_OUTLINE));
        if (shader && Main.layoutManager.primaryMonitor)
            this._open(name, shader);
    }

    _createPopup(name) {
        const box = new St.BoxLayout({
            // `vertical` was replaced by `orientation` in GNOME 48, removed in 51
            ...(SHELL_VERSION >= 48
                ? { orientation: Clutter.Orientation.VERTICAL }
                : { vertical: true }),
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        box.add_child(new St.Label({
            text: capitalizeWords(name),
            x_align: Clutter.ActorAlign.CENTER,
            style: 'font-size: 18pt; font-weight: bold; margin-bottom: 8px;',
        }));
        box.add_child(new St.Label({
            text: this._gettext('Click to close the preview'),
            x_align: Clutter.ActorAlign.CENTER,
        }));

        const popup = new St.Button({
            child: box,
            width: PREVIEW_WIDTH,
            height: PREVIEW_HEIGHT,
            style: 'background-color: #36363a; color: #ffffff; border-radius: 18px;',
        });

        Main.layoutManager.addTopChrome(popup);

        const { x, y, width, height } = Main.layoutManager.primaryMonitor;
        popup.set_position(
            Math.round(x + (width - PREVIEW_WIDTH) / 2),
            Math.round(y + (height - PREVIEW_HEIGHT) / 2),
        );

        return popup;
    }

    _open(name, shader) {
        this._destroyPopup();

        const popup = this._createPopup(name);
        this._popup = popup;

        popup.connect('clicked', () => this._close(popup, name));

        applyShader(
            popup,
            shader,
            1,
            0,
            this._settings.get_int(Keys.PREVIEW_DURATION),
            null,
            TAG,
            Main.layoutManager.primaryMonitor,
        );
    }

    _close(popup, name) {
        const shader = this._effectManager.getPreviewShader(name, this._settings.get_boolean(Keys.PREVIEW_OUTLINE));
        if (!shader) {
            this._destroyPopup();
            return;
        }
        popup.reactive = false;

        applyShader(
            popup,
            shader,
            0,
            1,
            this._settings.get_int(Keys.PREVIEW_DURATION),
            () => this._destroyPopup(),
            TAG,
            Main.layoutManager.primaryMonitor,
        );
    }

    _destroyPopup() {
        this._popup?.[TAG]?.stop();
        this._popup?.destroy();
        this._popup = null;
    }
}
