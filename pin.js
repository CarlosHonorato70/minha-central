// PIN deste aparelho: uma tranca de tela, para quem pegar o celular desbloqueado.
// Não criptografa os registros. O PIN não é guardado, só um resumo dele com sal,
// e não vai para a conta nem para o backup.
const K = 'central-pin', KE = 'central-pin-erros', ESPERA = 60000, VOLTAS = 250000;

export function criar({ esc, campo, avisar, sync }) {
  const $ = s => document.querySelector(s);
  const ler = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const ligado = () => !!ler(K);
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  let travado = false, saiu = 0, liberar = null, conferindo = false;

  async function resumo(pin, sal) {
    const c = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: VOLTAS }, c, 256));
  }
  async function guardar(pin) {
    const sal = hex(crypto.getRandomValues(new Uint8Array(16)));
    localStorage.setItem(K, JSON.stringify({ sal, resumo: await resumo(pin, sal), n: pin.length }));
    localStorage.removeItem(KE);
  }
  const remover = () => { localStorage.removeItem(K); localStorage.removeItem(KE); };

  // Depois de 5 erros, cada nova tentativa exige uma espera maior, até 15 minutos.
  async function conferir(pin) {
    const e = ler(KE) || { n: 0, ate: 0 }, falta = Math.ceil((e.ate - Date.now()) / 1000);
    if (falta > 0) throw new Error(`Muitas tentativas. Espere ${falta > 60 ? `${Math.ceil(falta / 60)} minutos` : `${falta} segundos`}.`);
    const p = ler(K);
    if (await resumo(pin, p.sal) === p.resumo) { localStorage.removeItem(KE); return; }
    const n = e.n + 1, s = n < 5 ? 0 : Math.min(900, 30 * 2 ** (n - 5));
    localStorage.setItem(KE, JSON.stringify({ n, ate: Date.now() + s * 1000 }));
    throw new Error(s ? `PIN incorreto. Espere ${s >= 60 ? `${s / 60} minuto(s)` : `${s} segundos`} para tentar de novo.` : 'PIN incorreto.');
  }

  const entrada = (nome, x = '') => `<input name="${nome}" class="pin" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" required ${x}>`;

  /* ---------- tranca ---------- */
  function telaPin() {
    $('#tranca').innerHTML = `<form data-form="pin" data-modo="abrir"><p class="marcapin">Minha Central</p><h2>Digite seu PIN</h2>${entrada('pin', 'aria-label="PIN" autofocus')}
      <p class="erropin" role="alert"></p><button class="botao">Entrar</button><button type="button" class="link" data-acao="pinEsqueci" style="margin:0">Esqueci o PIN</button></form>`;
  }
  function travar() {
    if (!ligado() || travado) return;
    travado = true; telaPin();
    if (!$('#tranca').open) $('#tranca').showModal();
    $('#tranca input').focus();
  }
  function destravar() { travado = false; $('#tranca').close(); $('#tranca').innerHTML = ''; liberar?.(); liberar = null; }
  $('#tranca').addEventListener('cancel', e => e.preventDefault());
  $('#tranca').addEventListener('close', () => { if (travado) $('#tranca').showModal(); });
  $('#tranca').addEventListener('input', e => { if (e.target.name === 'pin' && e.target.value.length === ler(K)?.n) e.target.form.requestSubmit(); });

  document.addEventListener('visibilitychange', () => {
    if (!ligado()) return document.documentElement.classList.remove('oculto');
    if (document.hidden) { saiu = Date.now(); document.documentElement.classList.add('oculto'); return; }
    const t = Date.now() - saiu; if (saiu && (t >= ESPERA || t < 0)) travar();
    document.documentElement.classList.remove('oculto');
  });

  /* ---------- ajustes ---------- */
  const blocoAjustes = () => `<h3 style="margin:24px 0 6px">PIN neste aparelho</h3>${ligado()
    ? '<p class="vazio" style="margin-bottom:12px">Ligado. O app pede o PIN ao abrir e quando você fica mais de 1 minuto fora dele.</p><div class="pilulas"><button class="botao claro" data-acao="pinTravar">Bloquear agora</button><button class="botao claro" data-acao="pinForm" data-id="trocar">Trocar PIN</button><button class="botao claro" data-acao="pinForm" data-id="desligar">Desligar PIN</button></div>'
    : '<p class="vazio" style="margin-bottom:12px">Protege seus registros de quem pegar o celular desbloqueado.</p><div class="pilulas"><button class="botao claro" data-acao="pinForm" data-id="criar">Criar PIN</button></div>'}`;
  function abrirForm(modo) {
    const atual = modo !== 'criar', novo = modo !== 'desligar';
    $('#janela').innerHTML = `<h2>${{ criar: 'Criar PIN', trocar: 'Trocar PIN', desligar: 'Desligar PIN' }[modo]}</h2><form data-form="pin" data-modo="${modo}">
      ${atual ? campo('PIN atual', entrada('atual')) : ''}${novo ? campo('Novo PIN (4 a 6 números)', entrada('novo')) + campo('Repita o novo PIN', entrada('repete')) : ''}
      ${novo ? `<p class="vazio">${sync.conectado() ? 'Se esquecer o PIN, você entra com a senha da sua conta.' : 'Guarde bem este PIN. Sem uma conta, quem esquece precisa apagar os registros deste aparelho e restaurar o backup.'}</p>` : ''}
      <p class="erropin" role="alert"></p><div class="acoes"><button type="button" class="botao claro" data-acao="fechar">Cancelar</button><button class="botao">${modo === 'desligar' ? 'Desligar' : 'Salvar'}</button></div></form>`;
    if (!$('#janela').open) $('#janela').showModal();
    $('#janela input').focus();
  }

  async function enviarForm(f, v) {
    if (conferindo) return;
    const modo = f.dataset.modo, erro = f.querySelector('.erropin'); conferindo = true; erro.textContent = '';
    try {
      if (modo === 'abrir') { await conferir(v.pin); return destravar(); }
      if (modo === 'senha') { await sync.conferirSenha(v.senha); remover(); destravar(); return avisar('PIN removido. Crie outro em Ajustes.'); }
      if ('novo' in v) {
        if (!/^\d{4,6}$/.test(v.novo)) throw new Error('Use de 4 a 6 números.');
        if (/^(\d)\1+$/.test(v.novo) || '0123456789'.includes(v.novo)) throw new Error('Escolha um PIN menos óbvio.');
        if (v.novo !== v.repete) throw new Error('Os dois PINs não são iguais.');
      }
      if ('atual' in v) await conferir(v.atual);
      if (modo === 'desligar') remover(); else await guardar(v.novo);
      $('#janela').close(); avisar(modo === 'desligar' ? 'PIN desligado.' : 'PIN salvo neste aparelho.');
    } catch (e) {
      erro.textContent = e.message;
      if (modo === 'abrir') { f.pin.value = ''; f.pin.focus(); }
    } finally { conferindo = false; }
  }

  const ACOES = {
    pinForm: b => abrirForm(b.dataset.id),
    pinTravar: () => { $('#janela').close(); travar(); },
    pinVoltar: () => { telaPin(); $('#tranca input').focus(); },
    pinEsqueci: () => {
      const s = sync.conectado();
      $('#tranca').innerHTML = `<form data-form="pin" data-modo="senha"><h2>Esqueci o PIN</h2>${s ? `<p>Entre com a senha da conta ${esc(sync.email())}.</p><input name="senha" type="password" required maxlength="72" autocomplete="current-password" aria-label="Senha da conta"><p class="erropin" role="alert"></p><button class="botao">Remover o PIN</button>`
        : '<p>Este aparelho não está ligado a uma conta. Para voltar a usar o app, é preciso apagar os registros daqui e depois restaurar o seu backup.</p>'}
        <button type="button" class="botao claro" data-acao="pinVoltar">Voltar</button>${s ? '' : '<button type="button" class="link" data-acao="pinApagar" style="margin:0">Apagar os registros deste aparelho</button>'}</form>`;
    },
    pinApagar: async () => {
      if (prompt('Isso apaga todos os registros e fotos deste aparelho, sem volta. Para confirmar, digite APAGAR.')?.trim().toUpperCase() !== 'APAGAR') return;
      await sync.limparAparelho(); remover(); destravar(); location.reload();
    }
  };

  return { blocoAjustes, enviarForm, ACOES, inicio: () => ligado() ? new Promise(ok => { liberar = ok; travar(); }) : Promise.resolve() };
}
