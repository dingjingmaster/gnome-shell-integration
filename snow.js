import Cairo from 'cairo';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const rates = {off: 0, light: 14, steady: 38, heavy: 80};
const columnWidth = 8;
const maxFlakes = 900;

export class Snow {
    constructor(settings, image) {
        this.settings = settings;
        this.image = new Gio.FileIcon({file: image});
        this.root = new St.Widget({reactive: false});
        this.drifts = new Map();
        this.flakes = [];
        this.spare = [];
        this.spawnBudget = 0;
        this.source = 0;
        this.lastFrame = 0;
        this.lastSurvey = 0;
        this.monitorsChanged = Main.layoutManager.connect('monitors-changed', () => this.clear());
        this.configure();
    }

    configure() {
        const s = this.settings;
        this.config = {
            enabled: s.get_boolean('enabled'),
            intensity: s.get_string('intensity'),
            density: s.get_double('density'),
            size: s.get_double('flake-size'),
            wind: s.get_double('wind'),
            accumulate: s.get_boolean('accumulate'),
            accumulation: s.get_double('accumulation-speed'),
            melt: s.get_boolean('melt'),
            ground: s.get_boolean('ground-snow'),
            groundDepth: s.get_int('ground-depth'),
            windows: s.get_boolean('window-snow'),
            docks: s.get_boolean('dock-snow'),
            ledgeDepth: s.get_int('ledge-depth'),
            cursor: s.get_boolean('cursor-interaction'),
            behind: s.get_boolean('behind-windows'),
            hideFullscreen: s.get_boolean('hide-on-fullscreen'),
            fps: s.get_int('fps'),
        };

        const parent = this.config.behind ? global.window_group : Main.layoutManager.uiGroup;
        if (this.root.get_parent() !== parent) {
            this.root.get_parent()?.remove_child(this.root);
            parent.add_child(this.root);
            if (this.config.behind) {
                const background = Main.layoutManager._backgroundGroup;
                if (background?.get_parent() === parent)
                    parent.set_child_above_sibling(this.root, background);
                else
                    parent.set_child_below_sibling(this.root, null);
            }
        }
        this.lastSurvey = 0;
        this.root.visible = this.config.enabled &&
            !(this.config.hideFullscreen && Main.layoutManager.monitors.some(monitor => monitor.inFullscreen));
        if (!this.config.enabled) {
            this.stop();
        } else if (this.fps !== this.config.fps || !this.source) {
            this.stop();
            this.fps = this.config.fps;
            this.source = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.round(1000 / this.fps),
                () => this.frame());
        }
    }

    stop() {
        if (this.source)
            GLib.Source.remove(this.source);
        this.source = 0;
        this.lastFrame = 0;
    }

    clear() {
        for (const flake of this.flakes) {
            flake.actor.hide();
            this.spare.push(flake.actor);
        }
        this.flakes.length = 0;
        for (const drift of this.drifts.values())
            drift.area.destroy();
        this.drifts.clear();
        this.spawnBudget = 0;
        this.lastSurvey = 0;
    }

    destroy() {
        this.stop();
        Main.layoutManager.disconnect(this.monitorsChanged);
        this.root.destroy();
    }

    frame() {
        const monitors = Main.layoutManager.monitors;
        const config = this.config;
        const hidden = config.hideFullscreen && monitors.some(monitor => monitor.inFullscreen);
        this.root.visible = !hidden;
        if (hidden || monitors.length === 0) {
            this.lastFrame = 0;
            return GLib.SOURCE_CONTINUE;
        }

        const now = GLib.get_monotonic_time() / 1e6;
        const dt = this.lastFrame ? Math.min(now - this.lastFrame, 0.08) : 1 / this.fps;
        this.lastFrame = now;
        if (now - this.lastSurvey >= 0.1) {
            this.survey(monitors);
            this.lastSurvey = now;
        }

        const rate = config.intensity === 'variable'
            ? 46 + 30 * Math.sin(now / 17)
            : rates[config.intensity];
        this.spawnBudget += rate * config.density * dt;
        const monitorWidth = monitors.reduce((sum, monitor) => sum + monitor.width, 0);
        while (this.spawnBudget >= 1 && this.flakes.length < maxFlakes) {
            let ticket = Math.random() * monitorWidth;
            const monitor = monitors.find(item => (ticket -= item.width) < 0) ?? monitors[0];
            this.spawn(monitor);
            this.spawnBudget--;
        }
        this.spawnBudget %= 1;

        const [pointerX, pointerY] = config.cursor ? global.get_pointer() : [Infinity, Infinity];
        for (let index = this.flakes.length - 1; index >= 0; index--) {
            const flake = this.flakes[index];
            const oldY = flake.y;
            const wind = (14 + 23 * Math.sin(now * 0.8 + flake.phase)) * config.wind;
            const distance = Math.hypot(flake.x - pointerX, flake.y - pointerY);
            if (distance < 42)
                flake.x += (flake.x - pointerX) * dt * (42 - distance) * 0.25;
            flake.x += wind * dt;
            flake.y += flake.speed * dt;
            if (flake.y > flake.bottom || this.deposit(flake, oldY)) {
                flake.actor.hide();
                this.spare.push(flake.actor);
                this.flakes[index] = this.flakes.at(-1);
                this.flakes.pop();
                continue;
            }
            const size = Math.max(11, Math.round(flake.size * config.size));
            if (flake.actor.icon_size !== size)
                flake.actor.icon_size = size;
            flake.actor.set_position(flake.x - size / 2, flake.y - size / 2);
            flake.actor.rotation_angle_z += flake.spin * dt;
        }
        this.updateDrifts(pointerX, pointerY, dt);
        return GLib.SOURCE_CONTINUE;
    }

    spawn(monitor) {
        let actor = this.spare.pop();
        if (!actor) {
            actor = new St.Icon({gicon: this.image, reactive: false});
            actor.set_pivot_point(0.5, 0.5);
            this.root.add_child(actor);
        }
        actor.opacity = 180 + Math.floor(Math.random() * 76);
        actor.rotation_angle_z = Math.random() * 60;
        actor.show();
        this.flakes.push({
            actor,
            x: monitor.x + Math.random() * monitor.width,
            y: monitor.y - 16,
            bottom: monitor.y + monitor.height + 18,
            speed: 55 + Math.random() * 110,
            size: 11 + Math.random() * 6,
            spin: (Math.random() - 0.5) * 44,
            phase: Math.random() * Math.PI * 2,
        });
    }

    survey(monitors) {
        const config = this.config;
        const surfaces = new Map();
        const add = (key, x, y, width, depth) => {
            if (width > 0 && depth > 0)
                surfaces.set(key, {x, y, width, depth});
        };
        if (config.accumulate && config.ground) {
            for (const monitor of monitors) {
                const bottom = monitor.y + monitor.height;
                if (!monitors.some(other => other.y === bottom &&
                    other.x < monitor.x + monitor.width && other.x + other.width > monitor.x))
                    add(`ground-${monitor.index}`, monitor.x, bottom, monitor.width, config.groundDepth);
            }
        }
        if (config.accumulate && config.windows && !Main.overview.visible) {
            const workspace = global.workspace_manager.get_active_workspace();
            const windows = global.display.sort_windows_by_stacking(
                global.get_window_actors().filter(actor => actor.visible && actor.meta_window)
                    .map(actor => actor.meta_window));
            for (const [index, window] of windows.entries()) {
                const types = [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG];
                if (window.minimized || window.is_fullscreen() ||
                    !window.located_on_workspace(workspace) || !types.includes(window.get_window_type()))
                    continue;
                const rect = window.get_frame_rect();
                const monitor = window.get_monitor();
                if (monitor < 0 || monitor >= monitors.length)
                    continue;
                const area = Main.layoutManager.getWorkAreaForMonitor(monitor);
                if (!area || rect.y - area.y < 8)
                    continue;
                const key = `window-${window.get_stable_sequence()}`;
                const depth = Math.min(config.ledgeDepth, rect.y - area.y);
                add(key, rect.x + 4, rect.y, rect.width - 8, depth);
                const surface = surfaces.get(key);
                if (surface)
                    surface.covers = windows.slice(index + 1).map(above => above.get_frame_rect())
                        .filter(above => above.y < rect.y && above.y + above.height > rect.y - depth);
            }
        }
        if (config.accumulate && config.docks && !Main.overview.visible) {
            for (const {actor} of Main.layoutManager._trackedActors ?? []) {
                if (!actor.mapped)
                    continue;
                const dock = actor.dash?.get_transformed_size ? actor.dash : actor;
                const [x, y] = dock.get_transformed_position();
                const [width, height] = dock.get_transformed_size();
                const bottomDock = monitors.some(m => y > m.y + m.height / 2 &&
                    Math.abs(y + height - m.y - m.height) <= 4 &&
                    x < m.x + m.width && x + width > m.x);
                if (bottomDock && width >= 100 && height >= 16 && height <= 180)
                    add(actor, Math.round(x), Math.round(y), Math.round(width), config.ledgeDepth);
            }
        }

        for (const [key, drift] of this.drifts) {
            if (!surfaces.has(key)) {
                drift.area.destroy();
                this.drifts.delete(key);
            }
        }
        for (const [key, surface] of surfaces) {
            let drift = this.drifts.get(key);
            if (!drift) {
                const area = new St.DrawingArea({reactive: false});
                drift = {area, heights: new Float32Array(0)};
                area.connect('repaint', () => this.paintDrift(drift));
                this.root.insert_child_at_index(area, 0);
                this.drifts.set(key, drift);
            }
            Object.assign(drift, surface, {covers: surface.covers ?? []});
            const columns = Math.ceil(surface.width / columnWidth);
            if (drift.heights.length !== columns) {
                const heights = new Float32Array(columns);
                heights.set(drift.heights.subarray(0, columns));
                drift.heights = heights;
            }
            drift.area.set_position(surface.x, surface.y - surface.depth);
            drift.area.set_size(surface.width, surface.depth);
            drift.area.queue_repaint();
        }
    }

    deposit(flake, oldY) {
        if (!this.config.accumulate)
            return false;
        let hit;
        let hitColumn;
        let hitY = Infinity;
        for (const drift of this.drifts.values()) {
            const column = Math.floor((flake.x - drift.x) / columnWidth);
            if (column < 0 || flake.x >= drift.x + drift.width || this.covered(drift, flake.x))
                continue;
            const top = drift.y - Math.min(drift.depth, drift.heights[column]);
            if (oldY <= top && flake.y >= top && top < hitY) {
                hit = drift;
                hitColumn = column;
                hitY = top;
            }
        }
        if (!hit)
            return false;
        const amount = this.config.accumulation;
        for (let offset = -2; offset <= 2; offset++) {
            const column = hitColumn + offset;
            if (column >= 0 && column < hit.heights.length)
                hit.heights[column] = Math.min(hit.depth, hit.heights[column] + amount / (1 + Math.abs(offset)));
        }
        hit.area.queue_repaint();
        return true;
    }

    covered(drift, x) {
        return drift.covers.some(rect => x >= rect.x && x < rect.x + rect.width);
    }

    updateDrifts(x, y, dt) {
        const melt = this.config.melt ? dt * 0.32 : 0;
        for (const drift of this.drifts.values()) {
            const sweep = Math.abs(drift.y - y) < drift.depth + 12;
            if (!melt && !sweep)
                continue;
            let changed = false;
            for (let index = 0; index < drift.heights.length; index++) {
                if (!drift.heights[index])
                    continue;
                const near = sweep && Math.abs(drift.x + index * columnWidth - x) < 30;
                const loss = melt + (near ? dt * 85 : 0);
                if (loss) {
                    drift.heights[index] = Math.max(0, drift.heights[index] - loss);
                    changed = true;
                }
            }
            if (changed)
                drift.area.queue_repaint();
        }
    }

    paintDrift(drift) {
        const cr = drift.area.get_context();
        try {
            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);
            cr.setSourceRGBA(0.93, 0.97, 1, 0.94);
            const heights = drift.heights;
            const height = index => {
                const x = drift.x + Math.min(drift.width - 0.5, (index + 0.5) * columnWidth);
                return this.covered(drift, x) ? 0 : Math.min(drift.depth, heights[index]);
            };
            cr.moveTo(0, drift.depth);
            cr.lineTo(0, drift.depth - height(0));
            for (let index = 0; index < heights.length; index++)
                cr.lineTo(Math.min(drift.width, (index + 0.5) * columnWidth), drift.depth - height(index));
            cr.lineTo(drift.width, drift.depth - height(heights.length - 1));
            cr.lineTo(drift.width, drift.depth);
            cr.closePath();
            cr.fill();
        } finally {
            cr.$dispose();
        }
    }
}
