// Evaluates a JavaScript expression in the launcher's page on the R1 and prints the result as JSON.
// It uses the WebView's debugging port over USB, which the debug build of the launcher leaves open.
// Needs Node 22 or newer and the R1 on the cable.
//   node tools/r1-eval.mjs 'page'                                      which page of the home deck is in front
//   node tools/r1-eval.mjs 'frames[1].contentDocument.body.innerText'  what the second deck page shows
import { execSync } from 'node:child_process';
const pid = execSync('adb shell cat /proc/net/unix').toString().match(/webview_devtools_remote_(\d+)/)?.[1];
if (!pid) { console.error('The launcher is not running, or it is not a debug build.'); process.exit(1); }
execSync(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`);
const target = (await (await fetch('http://127.0.0.1:9222/json')).json()).find(p => p.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => (ws.onopen = r));
ws.onmessage = m => {
  const r = JSON.parse(m.data);
  if (r.id !== 1) return;
  const threw = r.result.exceptionDetails;
  console.log(JSON.stringify(threw ? { threw: threw.exception?.description || threw.text } : r.result.result.value));
  ws.close();
  execSync('adb forward --remove tcp:9222');
  process.exit(threw ? 1 : 0);
};
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: process.argv[2], returnByValue: true, awaitPromise: true } }));
