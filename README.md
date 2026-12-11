# GNOME Shell Integration

GNOME Shell 50 扩展，在同一个设置窗口中提供「飘雪」「Compiz 窗口效果」「必应壁纸」「涟漪」「状态托盘」「简洁任务栏」和「桌面图标」七个标签页。

## 飘雪

六角雪花会随风下落和旋转，可在屏幕底部、窗口和程序坞顶部积雪。顶栏菜单可以切换降雪强度、清除积雪和打开设置。设置支持英文和简体中文。

## Compiz 窗口效果

拖动窗口时产生弹性形变，支持最大化、还原和调整大小动画。可切换预设，也可调整弹簧强度、摩擦力、速度、质量和网格。旧版 Compiz 扩展启用时，集成版自动让出窗口效果。

形变引擎来自 Mauro Pepe 的 Compiz Windows Effect（GPL-3.0-or-later）。

## 必应壁纸

自动更新桌面日图，设置页可选地区和 4K / 全高清分辨率，也可立即刷新并查看图片署名。地区留空时自动选择。原版必应壁纸运行时，集成版暂停更新。图片保存在 `${XDG_DATA_HOME:-~/.local/share}/gnome-shell-integration/bing`。

## 涟漪

壁纸切换和锁屏／解锁默认使用缩放模糊，弹出菜单默认使用涟漪。可在同一页调整效果、动画时长、电池选项和预览。继续读取 `~/.config/ripple_effects` 中的自定义着色器。原版 Ripple 运行时，集成版暂停接管过渡动画。

着色器及过渡模块来自 Nick Redwill 的 Ripple（GPL-3.0）。

## 状态托盘

提供 StatusNotifierItem／AppIndicator 应用图标、原生菜单、拖动排序与折叠。图标、交互和应用设置集中在同一页。默认使用原始彩色图标、16 px 大小、4 px 间距，放在顶栏右侧，点击打开菜单。默认顺序沿用本机配置。已有托盘服务运行时，集成版等待该服务退出。

托盘代码来自 Keith Vassallo 的 [Status Tray](https://github.com/keithvassallomt/status-tray)（GPL-3.0）。

## 简洁任务栏

任务栏、Dock、窗口预览、应用分组、快捷键和多显示器选项集中在「简洁任务栏」标签页。首次保持关闭，与本机原版的启用状态一致。启用后会使用本机现有的底部布局。遇到其他任务栏扩展时，集成版暂停接管面板。

任务栏代码来自 [Simple Taskbar](https://github.com/Sultech/simple-taskbar)（GPL-2.0-or-later）。集成版提供任务栏、Dock 和 GNOME 面板布局。

## 桌面图标

桌面文件、主文件夹、回收站和挂载驱动器在桌面上显示，支持拖放、自动排序和堆叠。默认值沿用本机 DING 的当前配置。点击方式、缩略图和隐藏文件继续与文件管理器共享设置。原版 DING 运行时，集成版暂停接管桌面图标。

桌面图标代码来自 Sergio Costas 的 [Desktop Icons NG](https://gitlab.com/rastersoft/desktop-icons-ng)（GPL-3.0-only）。

## 安装

在项目根目录打包，然后在运行 GNOME Shell 50 的机器上安装生成的 ZIP。

```sh
gnome-extensions pack --extra-source=snow.js --extra-source=snowflake.svg --extra-source=bing.js --extra-source=compiz.js --extra-source=compiz --extra-source=ripple.js --extra-source=ripple --extra-source=status-tray.js --extra-source=status-tray --extra-source=simple-taskbar.js --extra-source=simple-taskbar --extra-source=desktop-icons.js --extra-source=desktop-icons --extra-source=LICENSE --podir="$PWD/po" .
gnome-extensions install snowfall@dingjingmaster.github.io.shell-extension.zip
```

重新登录 GNOME 后启用扩展。

```sh
gnome-extensions enable snowfall@dingjingmaster.github.io
```

默认用 `Super+Alt+S` 开关降雪，用 `Super+Alt+C` 清除积雪。若原 Snowfall 也在运行，可在扩展设置中调整快捷键避免冲突。
