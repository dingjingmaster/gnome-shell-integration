import Gettext from 'gettext';

export const statusTraySchema = 'org.gnome.shell.extensions.dingjing-status-tray';
export const translate = text => Gettext.dgettext('snowfall@dingjingmaster.github.io', text);
