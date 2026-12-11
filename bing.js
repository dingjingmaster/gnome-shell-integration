import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

import {ExtensionState} from 'resource:///org/gnome/shell/misc/extensionUtils.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const originalUuid = 'BingWallpaper@ineffable-gmail.com';
const bingUrl = 'https://www.bing.com';
const options = ['bing-enabled', 'bing-market', 'bing-resolution', 'bing-refresh'];
const refreshInterval = 60 * 60;
const retryInterval = 15 * 60;

Gio._promisify(Gio.File.prototype, 'replace_contents_bytes_async', 'replace_contents_finish');
Gio._promisify(Soup.Session.prototype, 'send_and_read_async');

export class BingWallpaper {
    constructor(settings) {
        this.settings = settings;
        this.background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
        this.session = new Soup.Session({timeout: 30});
        this.directory = GLib.build_filenamev([GLib.get_user_data_dir(), 'gnome-shell-integration', 'bing']);
        this.request = null;
        this.timer = 0;

        this.changed = settings.connect('changed', (_settings, key) => {
            if (options.includes(key))
                this.sync();
        });
        this.originalChanged = Main.extensionManager.connect('extension-state-changed', (_manager, extension) => {
            if (extension.uuid === originalUuid)
                this.sync();
        });
        this.sync();
    }

    sync() {
        this.stop();
        if (!this.settings.get_boolean('bing-enabled')) {
            this.settings.set_string('bing-status', 'off');
            return;
        }
        const state = Main.extensionManager.lookup(originalUuid)?.state;
        if ([ExtensionState.ACTIVE, ExtensionState.ACTIVATING, ExtensionState.DEACTIVATING].includes(state)) {
            this.settings.set_string('bing-status', 'standby');
            return;
        }
        void this.refresh(true);
    }

    stop() {
        if (this.timer)
            GLib.Source.remove(this.timer);
        this.timer = 0;
        this.request?.cancel();
        this.request = null;
    }

    destroy() {
        this.stop();
        this.settings.disconnect(this.changed);
        Main.extensionManager.disconnect(this.originalChanged);
        this.settings.set_string('bing-status', 'idle');
    }

    async get(url, request) {
        const message = Soup.Message.new('GET', url);
        const bytes = await this.session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, request);
        if (message.get_status() !== Soup.Status.OK)
            throw new Error(`Bing returned HTTP ${message.get_status()}`);
        return bytes;
    }

    async refresh(force) {
        const request = new Gio.Cancellable();
        this.request = request;
        if (force)
            this.settings.set_string('bing-status', 'updating');
        let interval = refreshInterval;
        try {
            const market = this.settings.get_string('bing-market');
            const region = market ? `&mkt=${encodeURIComponent(market)}` : '';
            const metadata = await this.get(`${bingUrl}/HPImageArchive.aspx?format=js&idx=0&n=8&uhd=1${region}`, request);
            const images = JSON.parse(new TextDecoder().decode(metadata.get_data())).images;
            const image = images?.find(item => item.wp !== false && /^\/th\?id=OHR\.[\w.-]+$/.test(item.urlbase));
            if (!image)
                throw new Error('Bing returned no suitable wallpaper');

            const resolution = this.settings.get_string('bing-resolution');
            const file = await this.download(image, resolution, request);
            if (this.request !== request)
                return;

            const uri = file.get_uri();
            if (force || this.lastUri !== uri) {
                this.background.set_string('picture-uri', uri);
                this.background.set_string('picture-uri-dark', uri);
                this.lastUri = uri;
            }
            this.settings.set_string('bing-attribution', image.copyright ?? '');
            this.settings.set_string('bing-status', 'ready');
        } catch (error) {
            if (this.request !== request)
                return;
            interval = retryInterval;
            this.settings.set_string('bing-status', 'failed');
            console.warn(`Bing Wallpaper: ${error.message}`);
        } finally {
            if (this.request === request) {
                this.request = null;
                this.timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, interval, () => {
                    this.timer = 0;
                    void this.refresh(false);
                    return GLib.SOURCE_REMOVE;
                });
            }
        }
    }

    async download(image, resolution, request) {
        if (GLib.mkdir_with_parents(this.directory, 0o755) !== 0)
            throw new Error('Could not create the wallpaper folder');
        const id = image.urlbase.slice('/th?id=OHR.'.length);
        const file = Gio.File.new_for_path(GLib.build_filenamev([this.directory, `${id}_${resolution}.jpg`]));
        if (file.query_exists(request))
            return file;

        let bytes;
        try {
            bytes = await this.getImage(image, resolution, request);
        } catch (error) {
            if (resolution !== 'UHD' || request.is_cancelled())
                throw error;
            return this.download(image, '1920x1080', request);
        }
        await file.replace_contents_bytes_async(bytes, null, false, Gio.FileCreateFlags.NONE, request);
        return file;
    }

    async getImage(image, resolution, request) {
        const bytes = await this.get(`${bingUrl}${image.urlbase}_${resolution}.jpg&pid=hp`, request);
        const data = bytes.get_data();
        if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff)
            throw new Error('Bing did not return a JPEG wallpaper');
        return bytes;
    }
}
