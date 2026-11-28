const { spawn } = require('child_process');
const path = require('path');

const baseDir = __dirname;
const serverDir = path.join(baseDir, 'server');
const clientDir = path.join(baseDir, 'client');

console.log('Starting Smart Ambulance Backend (port 5000) and Frontend (port 5173)...');

const serverProc = spawn('npm run dev', {
  cwd: serverDir,
  stdio: 'inherit',
  shell: true,
});

const clientProc = spawn('npm run dev', {
  cwd: clientDir,
  stdio: 'inherit',
  shell: true,
});

const shutdown = () => {
  serverProc.kill();
  clientProc.kill();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

serverProc.on('exit', (code) => {
  if (code !== null && code !== 0) {
    console.error(`Backend exited with code ${code}`);
  }
});

clientProc.on('exit', (code) => {
  if (code !== null && code !== 0) {
    console.error(`Frontend exited with code ${code}`);
  }
});
