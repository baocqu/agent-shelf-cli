import { spawn } from 'node:child_process'

export function browserCommand(url, platform = process.platform) {
  if (!/^http:\/\/127\.0\.0\.1:\d+\/#\w+$/.test(url)) throw Error('Expected a local dashboard URL.')
  if (platform === 'win32') return ['rundll32.exe', ['url.dll,FileProtocolHandler', url]]
  return [platform === 'darwin' ? 'open' : 'xdg-open', [url]]
}

export function openBrowser(url) {
  const [command, args] = browserCommand(url)
  const child = spawn(command, args, { stdio: 'ignore', windowsHide: true })
  const fallback = () => console.error('Open the private URL above manually. 请手动打开上方私有链接。')
  child.once('error', fallback)
  child.once('exit', code => { if (code) fallback() })
  child.unref()
}
