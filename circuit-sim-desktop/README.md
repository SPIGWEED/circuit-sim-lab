# 电路仿真实验室 · Windows 桌面版

将同目录的 `circuit-sim.html`（根目录 `circuit-sim.html` 的副本）原样封装为 Windows x64 单文件便携版 EXE。

## 构建

```powershell
npm.cmd install
npm.cmd run dist
```

产物：`dist/电路仿真实验室.exe`。无需安装，双击运行；首次启动需要解压缩，等待几秒即可。

## 验证已打包的 EXE

```powershell
node smoke-test.js ".\dist\电路仿真实验室.exe"
```

测试使用独立临时用户目录，不污染正常使用时的模板和 AI 配置。覆盖窗口加载、元件库、示例电路求解、本地模板存储、JSON 导出及页面脚本异常，并保存截图。

## 说明

- EXE 未购买代码签名证书，Windows SmartScreen 可能提示“未知发布者”。
- 仿真和模板功能离线可用；AI 直连需要网络及用户自己的 OpenAI 兼容接口配置。
- 本程序不包含或预置任何 AI 密钥。
