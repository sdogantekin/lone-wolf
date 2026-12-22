// Machine-wide limit on heavy jobs: const release = await slot('gpu'|'cpu'). Released on exit; slots of dead processes are reclaimed.
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const LIMIT = { gpu: 3, cpu: 3 };
export async function slot(kind = 'gpu') {
  const root = join(tmpdir(), 'lone-wolf-slots'); mkdirSync(root, { recursive: true });
  for (;;) {
    for (let i = 0; i < LIMIT[kind]; i++) {
      const f = join(root, `${kind}${i}`);
      try { writeFileSync(f, String(process.pid), { flag: 'wx' }); const release = () => { try { if (readFileSync(f, 'utf8') === String(process.pid)) rmSync(f); } catch { } }; process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => process.exit(1)); return release; }
      catch { try { const pid = +readFileSync(f, 'utf8'); if (pid) process.kill(pid, 0); } catch (e) { if (e.code === 'ESRCH') try { rmSync(f); } catch { } } }
    }
    await new Promise(r => setTimeout(r, 150 + Math.random() * 200));
  }
}
