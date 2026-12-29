// Conta e sincronização com o Supabase. O app funciona inteiro sem isto:
// os registros ficam no aparelho e, com login, são espelhados na conta.
// A chave abaixo é pública; quem protege os dados são as regras do banco (banco.sql).
const URL_BASE = 'https://norflunzxepjudqzwxjd.supabase.co', CHAVE = 'sb_publishable_imH47R4mevbJEmqsoKYxqQ_UqndOWN6';
const K = { sessao: 'central-sessao', dono: 'central-dono', cursor: 'central-cursor', ultimo: 'central-sync' };
const ERROS = {
  invalid_credentials: 'E-mail ou senha não conferem.', email_not_confirmed: 'Abra o link que enviamos para confirmar seu e-mail.',
  weak_password: 'Escolha uma senha mais forte.', over_email_send_rate_limit: 'Muitos e-mails enviados. Tente de novo mais tarde.',
  over_request_rate_limit: 'Muitas tentativas. Espere alguns minutos.', email_address_not_authorized: 'O envio de e-mails ainda não está liberado para este endereço.',
  same_password: 'Escolha uma senha diferente da anterior.', user_already_exists: 'Já existe uma conta com este e-mail.', email_address_invalid: 'Confira o e-mail.'
};

export function criar({ D, esc, campo, texto, avisar, aoMudar }) {
  const $ = s => document.querySelector(s);
  const ler = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const guardar = (k, v) => v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v));
  const sessao = () => ler(K.sessao);
  let estado = '', rodando = false, denovo = false, espera, tokenSenha = '';

  /* ---------- rede ---------- */
  async function chamar(caminho, { token, ...o } = {}) {
    let r;
    try { r = await fetch(URL_BASE + caminho, { ...o, headers: { apikey: CHAVE, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(typeof o.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...o.headers } }); }
    catch { throw Object.assign(new Error('Sem conexão. Seus registros estão salvos neste aparelho.'), { rede: true }); }
    if (r.ok) return r;
    const c = await r.json().catch(() => ({})), cod = c.error_code || c.code;
    throw Object.assign(new Error(ERROS[cod] || 'O servidor recusou o pedido. Tente de novo.'), { status: r.status, cod, detalhe: c.msg || c.message });
  }
  const postar = (caminho, corpo, x = {}) => chamar(caminho, { method: 'POST', body: JSON.stringify(corpo), ...x });
  const montar = j => ({ token: j.access_token, renova: j.refresh_token, expira: Date.now() + j.expires_in * 1000, uid: j.user.id, email: j.user.email });

  async function renovar() {
    const s = sessao(); if (!s) throw new Error('Entre na sua conta.');
    try { const n = montar(await (await postar('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.renova })).json()); guardar(K.sessao, n); return n; }
    catch (e) { if ([400, 401, 403].includes(e.status)) { guardar(K.sessao, null); e.message = 'Sua sessão terminou. Entre de novo em Ajustes.'; } throw e; }
  }
  async function api(caminho, o = {}) {
    let s = sessao(); if (!s) throw new Error('Entre na sua conta.');
    if (s.expira < Date.now() + 60000) s = await renovar();
    try { return await chamar(caminho, { ...o, token: s.token }); }
    catch (e) { if (e.status !== 401) throw e; return chamar(caminho, { ...o, token: (await renovar()).token }); }
  }

  /* ---------- sincronização ---------- */
  const caminhoFoto = (uid, id) => `/storage/v1/object/fotos/${uid}/${id}.jpg`;
  const comFoto = r => r.tipo === 'foto' || (['referencia', 'memoria'].includes(r.tipo) && !!r.dados.temFoto);

  async function puxar(uid) {
    const c = ler(K.cursor), ini = c?.uid === uid && !D.vazio() ? new Date(Date.parse(c.em) - 120000).toISOString() : '';
    let ult = null, mudou = 0;
    for (;;) {
      const f = ult ? `&or=(recebido_em.gt.${encodeURIComponent(ult.recebido_em)},and(recebido_em.eq.${encodeURIComponent(ult.recebido_em)},id.gt.${ult.id}))` : ini ? `&recebido_em=gte.${ini}` : '';
      const l = await (await api(`/rest/v1/registros?select=id,tipo,dados,excluido,alterado_em,recebido_em&order=recebido_em.asc,id.asc&limit=500${f}`)).json();
      if (!l.length) break;
      mudou += await D.receber(l); ult = l.at(-1);
      if (l.length < 500) break;
    }
    if (ult) guardar(K.cursor, { uid, em: ult.recebido_em });
    return mudou;
  }

  async function enviar(uid) {
    let falhas = 0;
    const l = D.pendentes(), prontos = [];
    for (const r of l) {
      if (comFoto(r) && !r.excluido && !r.fotoNuvem) {
        const b = await D.lerFoto(r.id);
        if (b) {
          try { await api(caminhoFoto(uid, r.id), { method: 'POST', body: b, headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' } }); r.fotoNuvem = true; }
          catch (e) { if (e.rede || e.status === 401) throw e; console.error(e); falhas++; continue; }
        }
      }
      prontos.push(r);
    }
    for (let i = 0; i < prontos.length; i += 200) {
      const lote = prontos.slice(i, i + 200);
      await postar2(lote.map(({ id, tipo, dados, excluido, alterado_em }) => ({ user_id: uid, id, tipo, dados, excluido, alterado_em })));
      for (const r of lote.filter(x => x.excluido && comFoto(x))) await api(caminhoFoto(uid, r.id), { method: 'DELETE' }).catch(e => { if (e.rede) throw e; });
      await D.marcarEnviados(lote);
    }
    return falhas;
  }
  const postar2 = corpo => api('/rest/v1/registros?on_conflict=user_id,id', { method: 'POST', body: JSON.stringify(corpo), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });

  async function baixarFotos(uid) {
    const tem = new Set(await D.fotosGuardadas()); let n = 0;
    for (const r of D.brutos().filter(x => comFoto(x) && !x.excluido && !x.sujo && !tem.has(x.id))) {
      try { await D.salvarFoto(r.id, new Blob([await (await api(`/storage/v1/object/authenticated/fotos/${uid}/${r.id}.jpg`)).arrayBuffer()], { type: 'image/jpeg' })); n++; }
      catch (e) { if (e.rede) throw e; console.warn('Foto não encontrada na conta', r.id); }
    }
    return n;
  }

  const mostrar = t => { estado = t; const e = $('#estadoSync'); if (e) e.textContent = t; };
  const hora = t => new Date(t).toLocaleString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const situacao = () => estado || (ler(K.ultimo) ? `Sincronizado em ${hora(ler(K.ultimo))}.` : 'Ainda não sincronizado.');

  async function sincronizar() {
    if (!sessao()) return false;
    if (rodando) { denovo = true; return false; }
    rodando = true; let ok = false;
    const tarefa = async trava => {
      if (trava === null) return; // outra aba já está cuidando disso
      const { uid } = sessao(); mostrar('Sincronizando…');
      const mudou = await puxar(uid), falhas = await enviar(uid), fotos = await baixarFotos(uid);
      guardar(K.ultimo, Date.now()); mostrar(falhas ? `${falhas} foto(s) não puderam ser enviadas.` : ''); mostrar(situacao()); if (!falhas) estado = '';
      if (mudou || fotos) aoMudar();
      ok = true;
    };
    try { await (navigator.locks ? navigator.locks.request('central-sync', { ifAvailable: true }, tarefa) : tarefa()); }
    catch (e) { console.warn('Sincronização', e.cod || '', e.detalhe || e.message); mostrar(e.message); }
    rodando = false;
    if (denovo) { denovo = false; agendar(); }
    return ok;
  }
  function agendar(ms = 2500) { if (!sessao()) return; clearTimeout(espera); espera = setTimeout(sincronizar, ms); }

  /* ---------- telas ---------- */
  function blocoAjustes() {
    const s = sessao();
    return `<h3 style="margin:24px 0 6px">Celular e computador</h3>${s ? `<p class="vazio">Conta: ${esc(s.email)}</p><p class="vazio" id="estadoSync" role="status" style="margin-bottom:12px">${esc(situacao())}</p>
      <div class="pilulas"><button class="botao claro" data-acao="syncAgora">Sincronizar agora</button><button class="botao claro" data-acao="sair">Sair</button><button class="botao claro" data-acao="sairApagar">Sair e limpar este aparelho</button></div>
      <p style="margin-top:14px"><button class="link" data-acao="excluirConta">Excluir minha conta</button></p>`
      : `<p class="vazio" style="margin-bottom:12px">Entre com a mesma conta nos seus aparelhos para ver os mesmos registros em todos.</p><div class="pilulas"><button class="botao claro" data-acao="conta" data-id="entrar">Entrar</button><button class="botao claro" data-acao="conta" data-id="criar">Criar conta</button>${ler(K.dono) && !D.vazio() ? '<button class="botao claro" data-acao="soLimpar">Limpar este aparelho</button>' : ''}</div>`}`;
  }
  const TELAS = {
    entrar: ['Entrar', 'Entrar', true], criar: ['Criar conta', 'Criar conta', true], recuperar: ['Recuperar senha', 'Enviar link', false], nova: ['Nova senha', 'Salvar senha', true]
  };
  function abrir(modo) {
    const [titulo, botao, senha] = TELAS[modo];
    $('#janela').innerHTML = `<h2>${titulo}</h2>${modo === 'entrar' ? '<p style="margin-bottom:14px">Use a mesma conta no celular e no computador para ver os mesmos registros nos dois.</p>' : ''}<form data-form="conta" data-modo="${modo}">
      ${modo === 'nova' ? '' : campo('E-mail', texto('email', '', 'type="email" required autocomplete="email" maxlength="200"'))}
      ${senha ? campo(modo === 'entrar' ? 'Senha' : 'Senha (8 caracteres ou mais)', texto('senha', '', `type="password" required maxlength="72" ${modo === 'entrar' ? 'autocomplete="current-password"' : 'minlength="8" autocomplete="new-password"'}`)) : ''}
      ${modo === 'criar' ? '<label class="marcar" style="border-radius:16px;align-items:flex-start"><input type="checkbox" name="aceito" required><span>Concordo em guardar meus registros e fotos na nuvem, incluindo o que eu escrever sobre saúde, finanças e fé. Posso excluir a conta quando quiser.</span></label>' : ''}
      ${['entrar', 'criar'].includes(modo) && !D.vazio() ? '<p class="vazio">O que já está neste aparelho será somado à conta.</p>' : ''}
      <div class="acoes"><button type="button" class="botao claro" data-acao="fechar">Cancelar</button><button class="botao">${botao}</button></div></form>
      ${modo === 'entrar' ? '<p class="pilulas" style="margin-top:20px;gap:24px"><button class="link" data-acao="conta" data-id="criar">Ainda não tenho conta</button><button class="link" data-acao="conta" data-id="recuperar">Esqueci a senha</button></p>' : ''}`;
    if (!$('#janela').open) $('#janela').showModal();
    $('#janela input')?.focus();
  }

  async function enviarForm(f, v) {
    const b = f.querySelector('.botao:not(.claro)'); if (b.disabled) return; b.disabled = true;
    try {
      const modo = f.dataset.modo, email = (v.email || '').trim().toLowerCase();
      if (modo === 'criar') {
        const j = await (await postar('/auth/v1/signup', { email, password: v.senha, data: { consentimento: new Date().toISOString() } })).json();
        if (!j.access_token) { $('#janela').innerHTML = `<h2>Confirme seu e-mail</h2><p>Enviamos um link para ${esc(email)}. Abra-o e depois entre com a sua senha. Se já existir uma conta com este e-mail, use “Entrar”.</p><div class="acoes" style="margin-top:16px"><button class="botao" data-acao="conta" data-id="entrar">Já confirmei</button></div>`; return; }
        return await receber(j);
      }
      if (modo === 'recuperar') { await postar('/auth/v1/recover', { email }); $('#janela').close(); return avisar('Se houver uma conta com este e-mail, o link chega em instantes.'); }
      if (modo === 'nova') { await chamar('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password: v.senha }), token: tokenSenha }); tokenSenha = ''; abrir('entrar'); return avisar('Senha alterada. Entre com ela.'); }
      await receber(await (await postar('/auth/v1/token?grant_type=password', { email, password: v.senha })).json());
    } finally { b.disabled = false; }
  }
  async function receber(j) {
    const s = montar(j), dono = ler(K.dono);
    if (dono && dono !== s.uid && !D.vazio()) throw new Error('Este aparelho guarda dados de outra conta. Em Ajustes, baixe um backup e use “Limpar este aparelho” antes.');
    guardar(K.sessao, s); guardar(K.dono, s.uid); $('#janela').close(); avisar('Conta conectada. Sincronizando…'); aoMudar();
    if (await sincronizar()) avisar('Tudo sincronizado.');
  }
  async function limparAparelho() {
    await D.limpar(); Object.values(K).forEach(k => guardar(k, null)); localStorage.removeItem('central-backup'); estado = '';
  }
  const encerrar = async () => { await api('/auth/v1/logout?scope=local', { method: 'POST' }).catch(() => {}); guardar(K.sessao, null); estado = ''; };

  const ACOES = {
    conta: b => abrir(b.dataset.id),
    // Botão da tela Hoje: sincroniza ou, sem conta neste aparelho, abre a entrada.
    syncBotao: async () => {
      if (!sessao()) return abrir('entrar');
      avisar('Sincronizando…');
      if (await sincronizar()) avisar('Tudo sincronizado.'); else avisar(situacao());
    },
    syncAgora: async () => { if (await sincronizar()) avisar('Tudo sincronizado.'); else avisar(situacao()); },
    sair: async () => { await encerrar(); $('#janela').close(); aoMudar(); avisar('Você saiu. Os registros continuam neste aparelho.'); },
    sairApagar: async () => {
      await sincronizar();
      const n = D.pendentes().length;
      if (!confirm(n ? `${n} registro(s) ainda não foram para a conta e serão perdidos. Limpar este aparelho mesmo assim?` : 'Limpar os registros deste aparelho? Eles continuam na sua conta.')) return;
      await encerrar(); await limparAparelho(); $('#janela').close(); aoMudar(); avisar('Aparelho limpo.');
    },
    soLimpar: async () => {
      if (!confirm('Apagar todos os registros e fotos deste aparelho? O que não estiver na conta ou em um backup será perdido.')) return;
      await limparAparelho(); $('#janela').close(); aoMudar(); avisar('Aparelho limpo.');
    },
    excluirConta: async () => {
      if (prompt('Isso apaga a conta e tudo o que está na nuvem, sem volta. Os registros deste aparelho continuam aqui. Para confirmar, digite EXCLUIR.')?.trim().toUpperCase() !== 'EXCLUIR') return;
      const { uid } = sessao();
      for (;;) {
        const l = await (await api('/storage/v1/object/list/fotos', { method: 'POST', body: JSON.stringify({ prefix: uid, limit: 100 }) })).json();
        if (!l.length) break;
        const r = await (await api('/storage/v1/object/fotos', { method: 'DELETE', body: JSON.stringify({ prefixes: l.map(x => `${uid}/${x.name}`) }) })).json();
        if (!r.length) throw new Error('Não consegui apagar as fotos da conta. Tente de novo.');
      }
      await api('/rest/v1/rpc/apagar_conta', { method: 'POST', body: '{}' });
      Object.values(K).forEach(k => guardar(k, null)); estado = ''; await D.marcarTudoPendente();
      $('#janela').close(); aoMudar(); avisar('Conta excluída. Os registros continuam neste aparelho.');
    }
  };

  function iniciar() {
    // Links de e-mail: nunca conectam a conta sozinhos, para ninguém ser levado à conta de outra pessoa.
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.has('access_token') || h.has('error_code') || h.has('error')) {
      history.replaceState(null, '', location.pathname);
      if (h.get('type') === 'recovery' && h.get('access_token')) { tokenSenha = h.get('access_token'); abrir('nova'); }
      else if (h.has('access_token')) { if (!sessao()) abrir('entrar'); avisar('E-mail confirmado. Entre com a sua senha.'); }
      else avisar('Este link expirou ou já foi usado. Peça outro.');
    }
    D.aoGravar(() => agendar());
    addEventListener('online', () => agendar(500));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) agendar(300); });
    setInterval(() => { if (!document.hidden) sincronizar(); }, 60000);
    agendar(300);
  }

  async function conferirSenha(senha) { guardar(K.sessao, montar(await (await postar('/auth/v1/token?grant_type=password', { email: sessao().email, password: senha })).json())); }

  return { iniciar, blocoAjustes, enviarForm, ACOES, limparAparelho, conferirSenha, conectado: () => !!sessao(), email: () => sessao()?.email || '' };
}
