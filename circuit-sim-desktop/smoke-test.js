const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const target = process.argv[2];
if (!target) {
  console.error('用法：node smoke-test.js "<EXE 路径>" [Electron 开发目录]');
  process.exit(2);
}

const exe = path.resolve(target);
const appDir = process.argv[3] ? path.resolve(process.argv[3]) : null;
const outputDir = path.join(__dirname, 'test-output');
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'circuit-sim-smoke-profile-'));
const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'circuit-sim-smoke-download-'));
const port = 9223;
fs.mkdirSync(outputDir, { recursive: true });

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const args = [
  ...(appDir ? [appDir] : []),
  `--remote-debugging-port=${port}`,
  '--remote-allow-origins=*',
  `--user-data-dir=${profileDir}`
];
const child = spawn(exe, args, { stdio: 'ignore', env, windowsHide: false });
let childError = null;
child.on('error', error => { childError = error; });

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function getTarget() {
  const deadline = Date.now() + 120000;
  let lastError = null;
  while (Date.now() < deadline) {
    if (childError) throw childError;
    if (child.exitCode !== null) throw new Error(`程序提前退出，退出码：${child.exitCode}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await response.json();
      const page = targets.find(item => item.type === 'page' && item.url.startsWith('file://'));
      if (page) return page;
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  throw new Error(`等待程序窗口超时：${lastError ? lastError.message : '未找到页面'}`);
}

async function main() {
  const page = await getTarget();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  const exceptions = [];
  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(message.params.exceptionDetails);
    }
  });

  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate(expression) {
    const result = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  }

  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });

  const readyDeadline = Date.now() + 30000;
  let initial = null;
  while (Date.now() < readyDeadline) {
    initial = await evaluate(`({
      ready: document.readyState,
      title: document.title,
      palette: document.querySelectorAll('#palette .pal').length,
      canvas: !!document.getElementById('cv'),
      width: innerWidth,
      height: innerHeight
    })`);
    if (initial.ready === 'complete' && initial.palette === 20 && initial.canvas) break;
    await sleep(300);
  }
  if (!initial || initial.ready !== 'complete' || initial.palette !== 20 || !initial.canvas) {
    throw new Error(`页面初始化不完整：${JSON.stringify(initial)}`);
  }

  const simulation = await evaluate(`(async () => {
    loadPreset('series');
    for (let i = 0; i < 8; i++) {
      frame(1000 + i * 16);
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    return {
      components: S.comps.length,
      wires: S.wires.length,
      solved: !!(S.res && S.res.ok),
      current: Math.abs([...S.net.wireEls.values()][0].I),
      canvasWidth: document.getElementById('cv').width,
      canvasHeight: document.getElementById('cv').height
    };
  })()`);
  if (!simulation.solved || simulation.components !== 3 || Math.abs(simulation.current - 0.1) > 0.001) {
    throw new Error(`示例电路求解异常：${JSON.stringify(simulation)}`);
  }
  if (!simulation.canvasWidth || !simulation.canvasHeight) throw new Error('画布尺寸为零');

  const stored = await evaluate(`(() => {
    const result = tplSaveCurrent('EXE 冒烟测试');
    return {
      saved: result.ok,
      stored: localStorage.getItem(TPL_KEY).includes('EXE 冒烟测试'),
      exported: tplDownload(TPLS[TPLS.length - 1])
    };
  })()`);
  if (!stored.saved || !stored.stored || !stored.exported) throw new Error(`模板存储或导出失败：${JSON.stringify(stored)}`);

  let exportedFile = null;
  const downloadDeadline = Date.now() + 15000;
  while (Date.now() < downloadDeadline && !exportedFile) {
    exportedFile = fs.readdirSync(downloadDir).find(name => name.endsWith('.circuit.json')) || null;
    if (!exportedFile) await sleep(250);
  }
  if (!exportedFile) throw new Error('未检测到导出的模板文件');
  const exportedJson = JSON.parse(fs.readFileSync(path.join(downloadDir, exportedFile), 'utf8'));
  if (exportedJson.name !== 'EXE 冒烟测试' || exportedJson.comps.length !== 3) throw new Error('导出的模板内容不正确');

  await sleep(500);
  const screenshot = await cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const screenshotPath = path.join(outputDir, 'exe-smoke-test.png');
  fs.writeFileSync(screenshotPath, Buffer.from(screenshot.data, 'base64'));
  if (exceptions.length) throw new Error(`页面存在脚本异常：${JSON.stringify(exceptions)}`);

  const report = {
    ok: true,
    executable: exe,
    title: initial.title,
    viewport: `${initial.width}x${initial.height}`,
    paletteButtons: initial.palette,
    simulation,
    localStorage: true,
    exportedFile,
    screenshot: screenshotPath,
    pageExceptions: exceptions.length
  };
  fs.writeFileSync(path.join(outputDir, 'smoke-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));

  await cdp('Browser.close');
  ws.close();
}

main().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
}).finally(async () => {
  await sleep(1500);
  if (child.exitCode === null) {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  }
});
