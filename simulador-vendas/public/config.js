// Configuração da interface.
// apiBase vazio = a API está no mesmo domínio (o servidor Node serve o site e a API).
// Se publicar a interface em outro domínio (ex.: Vercel/Netlify), coloque a URL do backend:
//   apiBase: 'https://simulador-api.onrender.com'
// e inclua o domínio da interface em ALLOWED_ORIGINS no backend.
window.SIMULADOR_CONFIG = {
  // Em localhost usa o servidor Node local; publicado, usa a Edge Function do Supabase.
  apiBase: /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? ''
    : 'https://xjzobdhgdztihgdbxfgc.supabase.co/functions/v1/simulador',
};
