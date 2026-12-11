# GNOME Shell Integration

## Snowfall

GNOME Shell 50 扩展。六角雪花会随风下落和旋转，可在屏幕底部、窗口和程序坞顶部积雪。顶栏菜单可以切换降雪强度、清除积雪和打开设置。设置支持英文和简体中文。

在项目根目录打包，然后在运行 GNOME Shell 50 的机器上安装生成的 ZIP。

```sh
gnome-extensions pack --extra-source=snow.js --extra-source=snowflake.svg --podir="$PWD/po" .
gnome-extensions install snowfall@dingjingmaster.github.io.shell-extension.zip
```

重新登录 GNOME 后启用扩展。

```sh
gnome-extensions enable snowfall@dingjingmaster.github.io
```

默认用 `Super+Alt+S` 开关降雪，用 `Super+Alt+C` 清除积雪。若原 Snowfall 也在运行，可在扩展设置中调整快捷键避免冲突。
