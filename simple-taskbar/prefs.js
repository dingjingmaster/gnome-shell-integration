// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import Gio from 'gi://Gio';

import {translate as _} from './translation.js';

import {addApplicationIconsGroup} from './src/prefs/applicationIconsGroup.js';
import {addDockAppearanceGroup} from './src/prefs/dockAppearanceGroup.js';
import {addDockBehaviorGroup} from './src/prefs/dockBehaviorGroup.js';
import {addTaskbarBehaviorGroup} from './src/prefs/taskbarBehaviorGroup.js';
import {createBlurMyShellState} from './src/prefs/blurMyShellState.js';
import {addPanelAppearancePage} from './src/prefs/panelAppearancePage.js';
import {addPanelItemsPage} from './src/prefs/panelItemsPage.js';
import {addDockItemsPage} from './src/prefs/dockItemsPage.js';
import {addLocationsGroup} from './src/prefs/locationsGroup.js';
import {addStartMenuPage} from './src/prefs/startMenuPage.js';
import {SettingsSignalTracker} from './src/prefs/settingsSignalTracker.js';
import {SettingsSearchController} from './src/prefs/settingsSearchController.js';
import {addGeneralPage} from './src/prefs/generalPage.js';
import {addDockHub, addTaskbarHub} from './src/prefs/panelSettingsHubs.js';
import {createRoutedSettings} from './src/shared/routedSettings.js';
export function fillTaskbarPage(window, page, createMainSettings, extensionPath, gettext) {
    Gtk.IconTheme.get_for_display(window.get_display()).add_search_path(
        `${extensionPath}/icons/scalable/actions`
    );
    window._settingsSearch = new SettingsSearchController(window);
    const createSettings = () => createRoutedSettings(createMainSettings());
    const settings = createSettings();
    const controls = new Adw.PreferencesGroup();
    const enabled = new Adw.SwitchRow({title: gettext('Enable Simple Taskbar')});
    settings.bind('integration-enabled', enabled, 'active', Gio.SettingsBindFlags.DEFAULT);
    const search = window._settingsSearch.createButton();
    search.valign = Gtk.Align.CENTER;
    enabled.add_suffix(search);
    controls.add(enabled);
    page.add(controls);
    const settingsSignalTracker = new SettingsSignalTracker();
    window.connect('close-request', () => {
        window._settingsSearch.destroy();
        window._settingsSearch = null;
        settingsSignalTracker.destroy();
    });
    const connectSettings = (object, signal, callback) =>
        settingsSignalTracker.connect(object, signal, callback);
    const blurMyShell = createBlurMyShellState(connectSettings);
    const blurMyShellPanelBlurEnabled =
        blurMyShell.blurMyShellPanelBlurEnabled;
    const panelPositions = [
        {value: 'left', label: _('Left')},
        {value: 'center', label: _('Center')},
        {value: 'right', label: _('Right')},
    ];

    addGeneralPage({window, page, settings, createSettings, connectSettings});

    const taskbar = addTaskbarHub({window, page, settings, connectSettings});
    const dock = addDockHub({window, page, settings, connectSettings});

    const startMenu = addStartMenuPage({
        window,
        page,
        settings,
        extensionPath,
        panelPositions,
        blurMyShellPanelBlurEnabled,
        blurMyShellPopupBlurEnabled: blurMyShell.blurMyShellPopupBlurEnabled,
        connectSettings,
    });
    blurMyShell.setStartMenuSync(startMenu.syncTransparency);

    const icons = addApplicationIconsGroup({
        pages: taskbar,
        dockPages: dock,
        settings,
        connectSettings,
        panelPositions,
    });

    const panelAppearance = addPanelAppearancePage({
        sizePage: taskbar.size,
        appearancePage: taskbar.appearance,
        settings,
        connectSettings,
        createSettings,
        blurMyShellPanelBlurEnabled,
        iconSizeRow: icons.iconSizeRow,
        iconSpacingRow: icons.iconSpacingRow,
        iconEdgePaddingRow: icons.iconEdgePaddingRow,
        appAlignmentRow: icons.appAlignmentRow,
        combineAppButtonsRow: icons.combineAppButtonsRow,
        syncLabelSensitivity: icons.syncLabelSensitivity,
    });
    blurMyShell.setPanelSyncs(
        panelAppearance.syncTransparency,
        panelAppearance.syncCustomColor
    );

    const dockAppearance = addDockAppearanceGroup({
        sizePage: dock.size,
        appearancePage: dock.appearance,
        settings,
        connectSettings,
        createSettings,
        blurMyShellPanelBlurEnabled,
        blurMyShellDockBlurEnabled: blurMyShell.blurMyShellDockBlurEnabled,
    });
    blurMyShell.setDockPanelSyncs(
        dockAppearance.syncTransparency,
        dockAppearance.syncCustomColor
    );

    addTaskbarBehaviorGroup({
        visibilityPage: taskbar.visibility,
        behaviorPage: taskbar.behavior,
        settings,
        connectSettings,
        isolateMonitorsSwitch: icons.isolateMonitorsSwitch,
    });
    addDockBehaviorGroup({
        visibilityPage: dock.visibility,
        behaviorPage: dock.behavior,
        settings,
        connectSettings,
    });

    addPanelItemsPage({
        window,
        settings,
        connectSettings,
        page: taskbar.items,
        panelPositions,
        followAppAlignmentSwitch: startMenu.followAppAlignmentSwitch,
    });
    addDockItemsPage({
        page: dock.items,
        settings,
        connectSettings,
        panelPositions,
    });

    addLocationsGroup({
        page: taskbar.locations,
        dockPage: dock.locations,
        settings,
        connectSettings,
    });

    window._settingsSearch.setPages([page]);
}
