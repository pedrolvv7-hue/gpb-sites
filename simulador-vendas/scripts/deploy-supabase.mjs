// Publica a Edge Function "simulador" pela API de gerenciamento do Supabase.
// Uso: SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... node scripts/deploy-supabase.mjs
// (Alternativa: supabase functions deploy simulador --no-verify-jwt, com a CLI do Supabase.)
import { copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const fnDir = `${root}supabase/functions/simulador/`;
const ref = process.env.SUPABASE_PROJECT_REF;
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!ref) throw new Error('Defina SUPABASE_PROJECT_REF.');

// rules.js é a mesma regra usada no navegador: copiamos para dentro da função.
await copyFile(`${root}public/shared/rules.js`, `${fnDir}rules.js`);

// curl respeita HTTPS_PROXY; o fetch do Node não.
const args = ['-sS', '-X', 'POST', `https://api.supabase.com/v1/projects/${ref}/functions/deploy?slug=simulador`,
  '-F', 'metadata={"name":"simulador","entrypoint_path":"index.ts","verify_jwt":false};type=application/json',
  '-F', 'file=@index.ts;type=application/typescript', '-F', 'file=@rules.js;type=application/javascript',
  '-w', '\\nHTTP %{http_code}\\n'];
if (token) args.push('-H', `Authorization: Bearer ${token}`);
console.log(execFileSync('curl', args, { cwd: fnDir, encoding: 'utf8' }));
