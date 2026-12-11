import Gettext from 'gettext';
import Gio from 'gi://Gio';

const domain = 'simple-taskbar@sultech';
const localedir = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('locale');
Gettext.bindtextdomain(domain, localedir.get_path());

export const translate = message => Gettext.dgettext(domain, message);
