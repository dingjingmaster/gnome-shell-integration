# GNOME Shell Integration

GNOME Shell 50 扩展，在同一个设置窗口中提供「飘雪」和「Compiz 窗口效果」两个标签页。

## 飘雪

六角雪花会随风下落和旋转，可在屏幕底部、窗口和程序坞顶部积雪。顶栏菜单可以切换降雪强度、清除积雪和打开设置。设置支持英文和简体中文。

## Compiz 窗口效果

拖动窗口时产生弹性形变，支持最大化、还原和调整大小动画。可切换预设，也可调整弹簧强度、摩擦力、速度、质量和网格。旧版 Compiz 扩展启用时，集成版自动让出窗口效果。

形变引擎来自 Mauro Pepe 的 Compiz Windows Effect（GPL-3.0-or-later）。

## 安装

在项目根目录打包，然后在运行 GNOME Shell 50 的机器上安装生成的 ZIP。

```sh
gnome-extensions pack --extra-source=snow.js --extra-source=snowflake.svg --extra-source=compiz.js --extra-source=compiz --podir="$PWD/po" .
gnome-extensions install snowfall@dingjingmaster.github.io.shell-extension.zip
```

重新登录 GNOME 后启用扩展。

```sh
gnome-extensions enable snowfall@dingjingmaster.github.io
```

默认用 `Super+Alt+S` 开关降雪，用 `Super+Alt+C` 清除积雪。若原 Snowfall 也在运行，可在扩展设置中调整快捷键避免冲突。
