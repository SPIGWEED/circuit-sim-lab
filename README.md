# 电路仿真实验室

面向高中通用技术 / 物理电路部分的**交互式电路仿真网页**：自己接线、摆元件，实时看到每个节点的电位、每根导线的电流，拖动变阻器看各点电位怎么跟着变。还内置「AI 画电路」——用一句话描述需求，AI 返回电路 JSON，页面校验后直接画出来。

![预览](docs/preview.png)

## 亮点

- **单文件零依赖**：`circuit-sim.html` 一个文件就是全部，双击用浏览器打开即可，**离线可用、不联网**
- **19 种元件**：电源、电源正极 +V、接地、定值电阻、滑动变阻器、四接线柱变阻器、电位器、光敏电阻、热敏电阻、开关、小灯泡、蜂鸣器、发光二极管、二极管、三极管 NPN/PNP、电容、继电器、电压表、电流表
- **真的在算电路**：改进节点法（MNA）+ 牛顿迭代求解；二极管/LED 指数模型，三极管 Ebers-Moll 模型（截止 / 放大 / 饱和自动判定），电容瞬态充放电，继电器带吸合/释放回差，小灯泡按实际功率 ÷ 额定功率算亮度
- **电流看得见**：导线按电流大小从青蓝渐变到橙红（色相变化，不用深浅），带流动箭头，速度与颜色都随电流变化，电流方向一目了然
- **教学向细节**：节点电位标签、导线电流读数、探针测量、短接警告、三极管状态、灯泡烧坏提醒；标签可拖动、隐藏、统一缩放
- **拖动变阻器实时曲线**：底部曲线图画出各等电位组电位随阻值变化的曲线，图上拖动就能改阻值
- **模板与分享**：保存 / 导入 / 导出电路（`.circuit.json`），还能用 `circuit-sim.html#circuit=<base64url>` 链接直接打开一份电路
- **框选、撤销/重做、触屏支持**：9 个内置示例电路（串联、分压、RC、光控小夜灯、温度报警、恒流源、镜像恒流源、自锁电路……）
- **Windows 桌面版**：Electron 便携 EXE，见 [Releases](https://github.com/SPIGWEED/circuit-sim-lab/releases/latest)

## 快速开始

**网页版**：下载本仓库，双击 `circuit-sim.html`（或用任意静态服务器托管）。

**桌面版（Windows x64）**：到 [Releases](https://github.com/SPIGWEED/circuit-sim-lab/releases/latest) 下载 `CircuitSimLab-v1.0.0-win-x64.exe`（文件内程序名为「电路仿真实验室」），双击运行，无需安装。
> EXE 未购买代码签名证书，Windows SmartScreen 可能提示「未知发布者」，选择「仍要运行」即可。

演示视频同样在 Releases 附件里：`CircuitSimLab-v1.0.0-demo.mp4`。

## 快捷键与操作

| 操作 | 说明 |
| --- | --- |
| `R` | 旋转 90° |
| `M` / `Shift+M` | 左右镜像 / 上下镜像 |
| `Delete` / `Backspace` | 删除选中元件 / 导线 / 连接点 |
| `Ctrl+Z` | 撤销 |
| `Ctrl+Y` / `Ctrl+Shift+Z` | 重做 |
| `Esc` | 取消当前操作 / 清空框选 |
| 滚轮 | 缩放画布 |
| 拖空白 | 平移画布 |
| 双击开关 | 切换闭合 / 断开 |
| 触屏长按元件 / 导线 | 弹出快捷菜单（删除、旋转、镜像、开关） |
| 触屏长按标签 | 隐藏该标签 |

## AI 画电路

两种用法，都不需要改页面代码：

1. **离线手动流程**（机房最稳）：在左侧「AI 画电路」写需求 → 点「复制提示词」→ 发给任意 AI 聊天 → 把返回的 JSON 粘回页面 → 点「生成并打开电路」。
2. **页面直连 AI**：在「AI 接口设置」里填 OpenAI 兼容接口地址、密钥、模型（例如 DeepSeek），之后一键生成。

详细说明见 [docs/AI-使用说明.md](docs/AI-使用说明.md)，可打印的提示词见 [AI-电路生成-提示词.md](AI-电路生成-提示词.md)。

## 目录结构

```
circuit-sim.html           产品本体（单文件网页，engine + ui 两个脚本块）
AI-电路生成-提示词.md       给 AI 的提示词（可打印；页面「复制提示词」用的是同一份，测试会比对一致性）
engine-test.js             求解器自检（39 项，解析解逐项对比）
ui-test.js                 界面自检（290 项，Node 沙箱模拟 DOM 与交互）
docs/
  ├─ AI-使用说明.md         AI 画电路使用说明
  ├─ HANDOFF.md            开发交接：架构、踩过的坑、已知边界（改代码前先读）
  └─ preview.png           README 预览截图
circuit-sim-desktop/       Windows 桌面版（Electron + electron-builder 便携 EXE）
  ├─ main.js / package.json / smoke-test.js / make_icon.py
  ├─ assets/               图标（icon.ico / icon.png）
  └─ circuit-sim.html      打包用副本，需与根目录的文件保持一致
```

> 改完根目录的 `circuit-sim.html` 后，记得同步一份到 `circuit-sim-desktop/circuit-sim.html`，否则重新打包出来的 EXE 还是旧页面。

## 测试

```bash
node engine-test.js     # 求解器：通过 39 项
node ui-test.js         # 界面与交互：通过 290 项
```

两个脚本都是确定性的，退出码非 0 即失败。桌面版打包后还可以跑冒烟测试：

```bash
node circuit-sim-desktop/smoke-test.js "circuit-sim-desktop/dist/电路仿真实验室.exe"
```

## 构建桌面版

```powershell
cd circuit-sim-desktop
npm.cmd install
npm.cmd run dist
```

产物在 `circuit-sim-desktop/dist/电路仿真实验室.exe`（便携单文件，首次启动会解压几秒）。

## 已知边界

- 只做直流 + 电容瞬态；不含交流电、运算放大器。
- 导线按 1 mΩ 建模，导线两端电位只差毫伏级，两位小数显示相同。
- 变阻器调到 0 Ω 时电流只受导线电阻限制，数值会非常大——是模型如实算出的结果。
- 三极管 Ube 随电流变化（约 0.65~0.80 V），课本近似取 0.7 V；放大区 `Ic ≈ β·Ib`。

## 开发文档

想改代码或接手维护，先读 [docs/HANDOFF.md](docs/HANDOFF.md)——里面有求解器与界面架构、20 条踩过的坑、以及每个新功能要同步改哪些地方。

## 许可

暂未声明开源许可。
