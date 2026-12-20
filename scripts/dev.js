import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function startProcess(label, command, args, cwd, color) {
  const proc = spawn(command, args, {
    cwd,
    stdio: 'pipe',
    shell: process.platform === 'win32',
    env: { ...process.env }
  });

  const prefix = `\x1b[${color}m[${label}]\x1b[0m`;
  proc.stdout.on('data', (chunk) => {
    chunk.toString().split(/\r?\n/).forEach((line) => {
      if (line.trim()) console.log(`${prefix} ${line}`);
    });
  });
  proc.stderr.on('data', (chunk) => {
    chunk.toString().split(/\r?\n/).forEach((line) => {
      if (line.trim()) console.error(`${prefix} ${line}`);
    });
  });
  proc.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`${prefix} exited with code ${code}`);
    }
  });
  return proc;
}

console.log('\x1b[36mStarting BLANKET RUN development servers...\x1b[0m');
const server = startProcess('API', 'npm', ['--prefix', 'server', 'run', 'dev'], rootDir, '34');
const client = startProcess('WEB', 'npm', ['--prefix', 'client', 'run', 'dev'], rootDir, '36');

function shutdown() {
  server.kill('SIGTERM');
  client.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
