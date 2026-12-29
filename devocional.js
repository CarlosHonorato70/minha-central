// Devocional: leitura bíblica, diário, versículos e orações.
// De propósito, não há sequência de dias, porcentagem nem aviso de atraso:
// a sugestão de leitura se redistribui sozinha pelos dias que restam.

const BIBLIA = ('Gênesis:50,Êxodo:40,Levítico:27,Números:36,Deuteronômio:34,Josué:24,Juízes:21,Rute:4,1 Samuel:31,2 Samuel:24,1 Reis:22,2 Reis:25,1 Crônicas:29,2 Crônicas:36,Esdras:10,Neemias:13,Ester:10,Jó:42,Salmos:150,Provérbios:31,Eclesiastes:12,Cânticos:8,Isaías:66,Jeremias:52,Lamentações:5,Ezequiel:48,Daniel:12,Oseias:14,Joel:3,Amós:9,Obadias:1,Jonas:4,Miqueias:7,Naum:3,Habacuque:3,Sofonias:3,Ageu:2,Zacarias:14,Malaquias:4,'
  + 'Mateus:28,Marcos:16,Lucas:24,João:21,Atos:28,Romanos:16,1 Coríntios:16,2 Coríntios:13,Gálatas:6,Efésios:6,Filipenses:4,Colossenses:4,1 Tessalonicenses:5,2 Tessalonicenses:3,1 Timóteo:6,2 Timóteo:4,Tito:3,Filemom:1,Hebreus:13,Tiago:5,1 Pedro:5,2 Pedro:3,1 João:5,2 João:1,3 João:1,Judas:1,Apocalipse:22')
  .split(',').map(x => { const [n, c] = x.split(':'); return [n, Number(c)]; });
const NT = 39, indices = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
const ESCOPOS = {
  completa: ['Bíblia inteira, de Gênesis a Apocalipse', indices(0, 66)],
  novoantes: ['Bíblia inteira, começando pelo Novo Testamento', [...indices(NT, 66), ...indices(0, NT)]],
  novo: ['Só o Novo Testamento', indices(NT, 66)],
  salmos: ['Salmos e Provérbios', [18, 19]]
};
const ORIGENS = { leitura: 'Leitura', mensagem: 'Mensagem ou culto', estudo: 'Estudo bíblico', livre: 'Conversa com Deus' };
const TIPOS = { pedido: 'Pedido', oracao: 'Oração', gratidao: 'Gratidão' };

export function criar({ D, esc, hoje, somar, data, fmt, plural, cartao, vazio, botaoNovo, ico, campo, texto, opcoes, E }) {
  const ID_PLANO = D.idFixo('plano-leitura');
  const plano = () => D.ler(ID_PLANO);
  const ciclo = () => plano()?.ciclo || 'livre';
  const ID_LEITURA = (l, c) => D.idFixo(`leitura:${ciclo()}:${l}:${c}`);
  const dcurta = d => fmt(d, { day: 'numeric', month: 'short' });
  const longa = d => fmt(d, { day: 'numeric', month: 'long', year: 'numeric' });
  const trecho = (t, n = 110) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n).trim()}…` : s; };

  function leitura() {
    const p = plano(), c = ciclo(), l = D.listar('leitura').filter(x => x.ciclo === c), lidos = new Set(l.map(x => `${x.livro}-${x.cap}`));
    const livros = ESCOPOS[p?.escopo]?.[1] || ESCOPOS.completa[1];
    const seq = livros.flatMap(i => Array.from({ length: BIBLIA[i][1] }, (_, k) => `${i}-${k + 1}`)), doPlano = new Set(seq);
    const hj = l.filter(x => x.data === hoje()).map(x => `${x.livro}-${x.cap}`).sort((a, b) => { const [i, k] = a.split('-').map(Number), [m, n] = b.split('-').map(Number); return i - m || k - n; });
    const falta = seq.filter(k => !lidos.has(k)), hjPlano = hj.filter(k => doPlano.has(k)).length;
    let prox = [];
    if (p && falta.length) {
      const dias = Math.round((data(p.fim) - data(hoje())) / 864e5) + 1;
      const meta = dias > 0 ? Math.ceil((falta.length + hjPlano) / dias) : 3;
      prox = falta.slice(0, Math.min(10, Math.max(0, meta - hjPlano)));
    }
    return { p, lidos, seq, falta, hj, prox, total: lidos.size, completos: BIBLIA.filter(([, n], i) => Array.from({ length: n }, (_, k) => lidos.has(`${i}-${k + 1}`)).every(Boolean)).length };
  }
  const nomeCap = k => { const [l, c] = k.split('-').map(Number); return `${BIBLIA[l][0]} ${c}`; };
  const linhaCap = (k, sim) => `<li><button class="check" data-acao="ler" data-id="${k}" aria-pressed="${sim}" aria-label="Li ${nomeCap(k)}"><i>${ico('check')}</i></button><span class="item">${nomeCap(k)}</span></li>`;

  function listaLeitura(l) {
    const itens = [...l.hj.slice(0, 10).map(k => linhaCap(k, true)), ...(l.hj.length > 10 ? [`<li><span class="item vazio">e mais ${plural(l.hj.length - 10, 'capítulo', 'capítulos')} hoje</span></li>`] : []), ...l.prox.map(k => linhaCap(k, false))];
    return itens.length ? `<ul class="lista">${itens.join('')}</ul>` : '';
  }

  function blocoLeitura(l) {
    if (!l.p) return cartao('Leitura bíblica', `<p>Escolha o que quer ler e até quando. A sugestão diária se ajusta ao seu ritmo.</p><p style="margin-top:14px"><button class="botao" data-acao="plano">Escolher minha leitura</button></p>`);
    return cartao('Leitura de hoje', `${listaLeitura(l)}${!l.falta.length ? '<p>Você chegou ao fim desta leitura. Guarde o que ela deixou em você.</p>' : !l.prox.length ? '<p style="margin-top:10px">A leitura sugerida para hoje está feita.</p>' : ''}
      <div class="barra fina" aria-hidden="true"><i style="width:${(l.seq.length - l.falta.length) / l.seq.length * 100}%;background:var(--verde)"></i></div>
      <p class="vazio">${plural(l.total, 'capítulo lido', 'capítulos lidos')}${l.completos ? ` e ${plural(l.completos, 'livro completo', 'livros completos')}` : ''}. O caminho vai até ${longa(l.p.fim)}.</p>`, { acao: '<button class="link" data-acao="plano">Ajustar</button>' });
  }

  function blocoCapitulos(l) {
    const i = Number(E.livro ?? (l.falta[0] || '0-1').split('-')[0]), [n, q] = BIBLIA[i], tudo = Array.from({ length: q }, (_, k) => l.lidos.has(`${i}-${k + 1}`)).every(Boolean);
    return cartao('Capítulos lidos', `<select data-mudar="livro" aria-label="Livro da Bíblia">${opcoes(BIBLIA.map(([x], k) => [String(k), x]), String(i))}</select>
      <div class="caps">${Array.from({ length: q }, (_, k) => `<button data-acao="ler" data-id="${i}-${k + 1}" aria-pressed="${l.lidos.has(`${i}-${k + 1}`)}" aria-label="${n} ${k + 1}">${k + 1}</button>`).join('')}</div>
      ${tudo ? '' : `<button class="link" data-acao="lerLivro" data-id="${i}">Marcar o livro inteiro</button>`}`);
  }

  // O versículo muda a cada dia, passando por todos os favoritos.
  function versiculoDoDia() {
    const v = D.listar('versiculo').sort((a, b) => a.id.localeCompare(b.id));
    return v.length ? v[Math.round(+data(hoje()) / 864e5) % v.length] : null;
  }
  const citacao = v => `<blockquote><p>${esc(v.texto)}</p><cite>${esc(v.titulo)}</cite></blockquote>`;

  function blocoVersiculos() {
    const l = D.listar('versiculo').sort((a, b) => (b.criado || '').localeCompare(a.criado || ''));
    return cartao('Versículos favoritos', l.length ? `<ul class="lista rolavel">${l.map(v => `<li><button class="item" data-acao="editar" data-tipo="versiculo" data-id="${v.id}"><span>${esc(v.titulo)}</span><small>${esc(trecho(v.texto))}</small></button></li>`).join('')}</ul>` : vazio('Guarde as palavras que falam com você.'), { acao: botaoNovo('versiculo') });
  }

  function blocoDiario() {
    const l = D.listar('devocional').sort((a, b) => b.data.localeCompare(a.data) || (b.criado || '').localeCompare(a.criado || ''));
    return cartao('Diário devocional', l.length ? `<ul class="lista rolavel">${l.map(x => `<li><button class="item" data-acao="editar" data-tipo="devocional" data-id="${x.id}"><span>${esc(x.titulo || x.passagem || trecho(x.texto, 50) || trecho(x.aplicacao, 50))}</span><small>${esc([dcurta(x.data), ORIGENS[x.origem], x.titulo && x.passagem].filter(Boolean).join(' · '))}</small>${x.aplicacao ? `<small>Para viver: ${esc(trecho(x.aplicacao, 90))}</small>` : ''}</button></li>`).join('')}</ul>` : vazio('Um espaço só seu, sem certo ou errado.'), { acao: botaoNovo('devocional', 'Escrever'), classe: 'larga' });
  }

  function blocoOracoes() {
    const t = D.listar('oracao').sort((a, b) => b.data.localeCompare(a.data)), ab = t.filter(o => !o.respondida), re = t.filter(o => o.respondida).sort((a, b) => (b.respostaData || '').localeCompare(a.respostaData || ''));
    return cartao('Orações', ab.length ? `<ul class="lista rolavel">${ab.map(o => `<li><button class="item" data-acao="editar" data-tipo="oracao" data-id="${o.id}"><span>${esc(o.titulo)}</span><small>${TIPOS[o.tipoOracao]} · ${dcurta(o.data)}</small></button>${o.tipoOracao === 'pedido' ? `<button class="avanca" data-acao="responder" data-id="${o.id}">Resposta</button>` : ''}</li>`).join('')}</ul>` : vazio('Escreva um pedido, uma oração ou um agradecimento.'), { acao: botaoNovo('oracao') })
      + cartao('Respostas e testemunhos', re.length ? `<ul class="lista rolavel">${re.map(o => `<li><button class="item" data-acao="editar" data-tipo="oracao" data-id="${o.id}"><span>${esc(o.titulo)}</span><small>${esc([o.respostaData && dcurta(o.respostaData), trecho(o.resposta)].filter(Boolean).join(' · '))}</small></button></li>`).join('')}</ul>` : vazio('As respostas ficam aqui, para você lembrar.'));
  }

  const datas = () => new Set(['leitura', 'devocional', 'oracao'].flatMap(t => D.listar(t).map(x => x.data)));
  function blocoEncontros() {
    const s = datas();
    return cartao('Dias de encontro', `<div class="pontinhos calmo" role="img" aria-label="Dias com leitura, oração ou escrita nas últimas quatro semanas">${Array.from({ length: 28 }, (_, i) => `<i class="${s.has(somar(hoje(), i - 27)) ? 'sim' : 'folga'}"></i>`).join('')}</div><p class="vazio">As últimas quatro semanas de leitura, oração e escrita. É só uma lembrança do caminho.</p>`);
  }

  function tela() {
    const l = leitura(), v = versiculoDoDia();
    return `<div class="grade intimo" style="margin-bottom:16px"><section class="cartao destaque larga abertura">${v ? citacao(v) : '<blockquote><p>Um tempo sem pressa, do seu jeito.</p></blockquote>'}
      <div class="pilulas"><button class="botao" data-acao="novo" data-tipo="devocional">Escrever no diário</button><button class="botao claro" data-acao="novo" data-tipo="oracao">Registrar oração</button></div></section>
      ${blocoLeitura(l)}${blocoCapitulos(l)}${blocoDiario()}${blocoOracoes()}${blocoVersiculos()}${blocoEncontros()}</div>`;
  }

  function cartaoHoje() {
    const v = versiculoDoDia(), p = plano();
    if (!v && !p) return '';
    return cartao('Tempo com Deus', `${v ? citacao(v) : ''}${p ? listaLeitura(leitura()) : ''}`, { acao: botaoNovo('devocional', 'Escrever'), classe: 'intimo' });
  }

  function listaDia(d) {
    const cap = D.listar('leitura').filter(x => x.data === d).length, l = [...D.listar('devocional').map(x => ['devocional', x]), ...D.listar('oracao').map(x => ['oracao', x])].filter(([, x]) => x.data === d);
    return (cap ? `<p>${plural(cap, 'capítulo lido', 'capítulos lidos')}</p>` : '') + (l.length ? `<ul class="lista">${l.map(([t, x]) => `<li><button class="item" data-acao="editar" data-tipo="${t}" data-id="${x.id}"><span>${esc(x.titulo || x.passagem || trecho(x.texto, 50) || 'Diário devocional')}</span></button></li>`).join('')}</ul>` : '');
  }

  const area = (n, v, linhas, ph = '') => `<textarea name="${n}" maxlength="20000" rows="${linhas}" placeholder="${ph}">${esc(v)}</textarea>`;
  const FORM = {
    plano: ['minha leitura', 'Ajustar', p => campo('O que quero ler', `<select name="escopo">${opcoes(Object.entries(ESCOPOS).map(([k, v]) => [k, v[0]]), p.escopo)}</select>`) + campo('Até quando', texto('fim', p.fim, 'type="date" required')) +
      (p.ciclo ? '<label class="marcar"><input type="checkbox" name="recomecar">Recomeçar do início, guardando o histórico</label>' : '')],
    devocional: ['página do diário', 'Nova', d => `<div class="dupla">${campo('Data', texto('data', d.data, 'type="date" required'))}${campo('Veio de', `<select name="origem">${opcoes(Object.entries(ORIGENS), d.origem)}</select>`)}</div>
      ${campo('Título (opcional)', texto('tituloLivre', d.titulo, 'maxlength="120"'))}${campo('Passagem ou mensagem', texto('passagem', d.passagem, 'maxlength="120" placeholder="Ex.: João 15"'))}
      ${campo('O que falou comigo', area('texto', d.texto, 7))}${campo('Como quero viver isso', area('aplicacao', d.aplicacao, 3))}`],
    versiculo: ['versículo', 'Novo', v => campo('Referência', texto('titulo', v.titulo, 'required maxlength="60" placeholder="Ex.: Salmos 23:1"')) + campo('Texto', area('texto', v.texto, 4)) + campo('Por que guardei', area('nota', v.nota, 2))],
    oracao: ['oração', 'Nova', o => `<div class="dupla">${campo('Tipo', `<select name="tipoOracao">${opcoes(Object.entries(TIPOS), o.tipoOracao)}</select>`)}${campo('Data', texto('data', o.data, 'type="date" required'))}</div>
      ${campo('Por quem ou pelo quê', texto('titulo', o.titulo, 'required maxlength="150"'))}${campo('Minha oração', area('texto', o.texto, 5))}
      <label class="marcar"><input type="checkbox" name="respondida" ${o.respondida ? 'checked' : ''}>Tenho uma resposta ou testemunho</label>
      <div data-se="resposta">${campo('O que aconteceu', area('resposta', o.resposta, 4))}<div style="margin-top:14px">${campo('Quando', texto('respostaData', o.respostaData || hoje(), 'type="date"'))}</div></div>`]
  };
  const ajustar = f => { f.querySelector('[data-se=resposta]').hidden = !f.respondida.checked; };
  const padrao = tipo => ({ devocional: { data: hoje(), origem: 'leitura' }, versiculo: {}, oracao: { data: hoje(), tipoOracao: 'pedido' } }[tipo]);

  const PREPARAR = {
    plano(v) {
      if (v.fim < hoje()) return { erro: 'Escolha uma data a partir de hoje.' };
      const p = plano(), dados = { escopo: v.escopo, fim: v.fim, ciclo: p?.ciclo && !v.recomecar ? p.ciclo : new Date().toISOString() };
      E.livro = undefined;
      return { dados, id: ID_PLANO };
    },
    devocional(v, id) {
      const { tituloLivre, ...dados } = v; dados.titulo = tituloLivre.trim();
      if (![dados.titulo, dados.passagem, dados.texto, dados.aplicacao].some(x => x.trim())) return { erro: 'Escreva pelo menos uma linha.' };
      if (!id) dados.criado = new Date().toISOString();
      return { dados, id };
    },
    versiculo(v, id) { if (!v.texto.trim()) return { erro: 'Escreva o texto do versículo.' }; if (!id) v.criado = new Date().toISOString(); return { dados: v, id }; },
    oracao(v, id) { v.respondida = !!v.respondida; if (!v.respondida) v.respostaData = ''; else if (!v.respostaData) v.respostaData = hoje(); return { dados: v, id }; }
  };

  const marcar = (l, c) => D.salvar('leitura', { livro: l, cap: c, ciclo: ciclo(), data: hoje() }, ID_LEITURA(l, c));
  const ACOES = {
    ler: async b => { const [l, c] = b.dataset.id.split('-').map(Number), id = ID_LEITURA(l, c); if (D.ler(id)) await D.excluir(id); else await marcar(l, c); },
    lerLivro: async b => { const l = Number(b.dataset.id); if (!confirm(`Marcar todos os capítulos de ${BIBLIA[l][0]} como lidos hoje?`)) return; for (let c = 1; c <= BIBLIA[l][1]; c++) if (!D.ler(ID_LEITURA(l, c))) await marcar(l, c); }
  };

  return {
    tela, cartaoHoje, listaDia, FORM, PREPARAR, ACOES, ajustar, padrao, datas,
    formPlano: () => { const h = hoje(), a = Number(h.slice(0, 4)) + (h.slice(5, 7) >= '11' ? 1 : 0); return { escopo: 'completa', fim: `${a}-12-31`, ...(plano() || {}), id: '' }; }
  };
}
