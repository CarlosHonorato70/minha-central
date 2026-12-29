// Criação de conteúdo: ideias, roteiros, calendário editorial, referências e perfil.
import { lerNum, num, reduzir } from './fitness.js';
import { criarGrafico } from './grafico.js';

const STATUS = { ideia: 'Ideia', desenvolvimento: 'Desenvolvimento', gravacao: 'Gravação', edicao: 'Edição', publicado: 'Publicado' };
const FORMATOS = { reels: 'Reels ou vídeo curto', carrossel: 'Carrossel', post: 'Post', stories: 'Stories', video: 'Vídeo longo', texto: 'Texto', outro: 'Outro' };
const METRICAS = { alcance: 'Alcance', curtidas: 'Curtidas', comentarios: 'Comentários', salvos: 'Salvamentos', envios: 'Compartilhamentos' };
const CORES = ['#f3cbbf', '#c5deec', '#f8e6a6'];
const ORDEM = Object.keys(STATUS);

// Só aceita endereços http(s); devolve '' se o texto não for um link válido.
export function lerLink(s) {
  const t = String(s ?? '').trim();
  if (!t || /\s/.test(t)) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : '';
  } catch { return ''; }
}

export function criar({ D, esc, hoje, somar, data, segunda, fmt, plural, cartao, vazio, botaoNovo, ico, campo, texto, opcoes, E }) {
  const ID_CFG = D.idFixo('conteudo');
  E.semCont ||= segunda(hoje()); E.contStatus ||= 'ideia'; E.contFrente ||= '';
  const grafico = criarGrafico({ esc, data, fmt, num });
  const cfg = () => ({ f1: 'Trabalho e criatividade', f2: 'Vida e opiniões', f3: 'Fé e valores', semana: 5, ...(D.ler(ID_CFG) || {}) });
  const frentes = () => { const c = cfg(); return [['f1', c.f1], ['f2', c.f2], ['f3', c.f3]]; };
  const nomeFrente = f => cfg()[f] || '', cor = f => CORES[['f1', 'f2', 'f3'].indexOf(f)] || '#e9dfd0';
  const todos = () => D.listar('conteudo');
  const doDia = d => todos().filter(c => c.data === d);
  const dcurta = d => fmt(d, { day: 'numeric', month: 'short' });
  const abrir = l => { const u = lerLink(l); return u ? `<a class="link" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Abrir</a>` : ''; };

  function linha(c) {
    const prox = ORDEM[ORDEM.indexOf(c.status) + 1];
    const info = [nomeFrente(c.frente), FORMATOS[c.formato], c.tema, c.data && dcurta(c.data)].filter(Boolean).join(' · ');
    return `<li><i class="ponto" style="--cor:${cor(c.frente)}"></i><button class="item" data-acao="editar" data-tipo="conteudo" data-id="${c.id}"><span>${esc(c.titulo)}</span><small>${esc(info)}</small></button>
      ${prox ? `<button class="avanca" data-acao="avancar" data-id="${c.id}" aria-label="Passar ${esc(c.titulo)} para ${STATUS[prox]}">${STATUS[prox]} ›</button>` : abrir(c.link)}</li>`;
  }

  function blocoIdeia() {
    return cartao('Teve uma ideia?', `<form class="rapido" data-form="ideia" style="margin:0"><input name="titulo" maxlength="200" required aria-label="Nova ideia" placeholder="Escreva antes que ela fuja"><button class="botao">Guardar</button></form>
      <p style="margin-top:12px">${plural(todos().filter(c => c.status === 'ideia').length, 'ideia guardada', 'ideias guardadas')}. Nenhuma precisa virar conteúdo agora.</p>`, { classe: 'destaque', acao: '<button class="link" data-acao="contconfig">Ajustar</button>' });
  }

  function blocoSemana() {
    const s = E.semCont, dias = Array.from({ length: 7 }, (_, i) => somar(s, i)), l = todos().filter(c => c.data >= s && c.data <= dias[6]), m = cfg().semana;
    const pub = l.filter(c => c.status === 'publicado').length;
    return cartao(`Semana de ${dcurta(s)}`, `<p style="margin-bottom:8px">${m ? `${l.length} de ${plural(m, 'conteúdo planejado', 'conteúdos planejados')}` : plural(l.length, 'conteúdo planejado', 'conteúdos planejados')}, ${plural(pub, 'publicado', 'publicados')}.</p>
      ${dias.map(d => `<div class="diaref"><h3>${fmt(d, { weekday: 'short', day: 'numeric' })}</h3><div>${l.filter(c => c.data === d).map(c => `<button class="etiqueta" style="background:${cor(c.frente)}" data-acao="editar" data-tipo="conteudo" data-id="${c.id}"><small>${STATUS[c.status]}</small>${esc(c.titulo)}</button>`).join('')}
      <button class="etiqueta mais1" data-acao="novo" data-tipo="conteudo" data-dia="${d}" aria-label="Planejar conteúdo em ${fmt(d, { weekday: 'long' })}">+</button></div></div>`).join('')}`,
      { classe: 'larga', acao: `<span style="display:flex;gap:6px"><button class="redondo" data-acao="semCont" data-n="-7" aria-label="Semana anterior">${ico('antes')}</button><button class="redondo" data-acao="semCont" data-n="7" aria-label="Próxima semana">${ico('depois')}</button></span>` });
  }

  function blocoProducao() {
    const f = todos().filter(c => !E.contFrente || c.frente === E.contFrente);
    const l = f.filter(c => c.status === E.contStatus).sort((a, b) => E.contStatus === 'publicado' ? (b.data || '').localeCompare(a.data || '') : (a.data || '9').localeCompare(b.data || '9') || (b.criado || '').localeCompare(a.criado || ''));
    return cartao('Produção', `<div class="pilulas" style="margin-bottom:10px" role="group" aria-label="Frente">${[['', 'Todas'], ...frentes()].map(([k, n]) => `<button class="pilula" data-acao="contFrente" data-id="${k}" aria-pressed="${E.contFrente === k}">${esc(n)}</button>`).join('')}</div>
      <div class="abas" role="group" aria-label="Status">${ORDEM.map(k => `<button data-acao="contStatus" data-id="${k}" aria-pressed="${E.contStatus === k}">${STATUS[k]} <b>${f.filter(c => c.status === k).length}</b></button>`).join('')}</div>
      ${l.length ? `<ul class="lista rolavel">${l.map(linha).join('')}</ul>` : vazio('Nada nesta etapa.')}`, { classe: 'larga', acao: botaoNovo('conteudo') });
  }

  function blocoDesempenho() {
    const l = todos().filter(c => c.status === 'publicado' && c.alcance), media = frentes().map(([k, n]) => { const x = l.filter(c => c.frente === k); return [k, n, x.length ? x.reduce((s, c) => s + c.alcance, 0) / x.length : 0, x.length]; });
    const max = Math.max(1, ...media.map(x => x[2]));
    return cartao('Desempenho', l.length ? `<h3>Alcance médio por frente</h3>${media.map(([k, n, v, q]) => `<div class="meta"><div class="linha"><span class="item">${esc(n)}<small>${q ? `${plural(q, 'conteúdo', 'conteúdos')} com métricas` : 'Ainda sem métricas'}</small></span>${q ? `<strong>${num(Math.round(v))}</strong>` : ''}</div>${q ? `<div class="barra"><i style="width:${v / max * 100}%;background:#7ba7c0"></i></div>` : ''}</div>`).join('')}
      <h3 style="margin-top:14px">Maior alcance</h3><ul class="lista">${[...l].sort((a, b) => b.alcance - a.alcance).slice(0, 5).map(c => `<li><button class="item" data-acao="editar" data-tipo="conteudo" data-id="${c.id}"><span>${esc(c.titulo)}</span><small>${esc(Object.entries(METRICAS).filter(([k]) => c[k]).map(([k, n]) => `${n.toLowerCase()} ${num(c[k])}`).join(' · '))}</small></button>${abrir(c.link)}</li>`).join('')}</ul>` : vazio('Abra um conteúdo publicado e anote as métricas para comparar.'));
  }

  function blocoPerfil() {
    const l = D.listar('perfil').sort((a, b) => a.data.localeCompare(b.data)), redes = [...new Set(l.map(x => x.rede))].sort();
    const r = redes.includes(E.rede) ? E.rede : redes[0], pts = l.filter(x => x.rede === r);
    return cartao('Crescimento do perfil', pts.length ? `${redes.length > 1 ? `<div class="pilulas" style="margin-bottom:12px">${redes.map(x => `<button class="pilula" data-acao="rede" data-id="${esc(x)}" aria-pressed="${x === r}">${esc(x)}</button>`).join('')}</div>` : `<p>${esc(r)}</p>`}${grafico(pts.map(x => ({ d: x.data, v: x.seguidores })), 'Seguidores', 'seguidores')}
      <details><summary>${plural(pts.length, 'registro', 'registros')}</summary><ul class="lista rolavel">${[...pts].reverse().map(x => `<li><button class="item" data-acao="editar" data-tipo="perfil" data-id="${x.id}"><span>${num(x.seguidores)} seguidores</span><small>${fmt(x.data, { day: 'numeric', month: 'long', year: 'numeric' })}</small></button></li>`).join('')}</ul></details>` : vazio('Anote os seguidores de vez em quando, sem pressa.'), { acao: botaoNovo('perfil', 'Registrar') });
  }

  function blocoReferencias() {
    const l = D.listar('referencia').sort((a, b) => (b.criado || '').localeCompare(a.criado || ''));
    return cartao('Referências e inspirações', l.length ? `<div class="mural">${l.map(r => `<div><button class="foto" data-acao="editar" data-tipo="referencia" data-id="${r.id}">${r.temFoto ? `<img data-foto="${r.id}" alt="${esc(r.titulo)}">` : ''}<b>${esc(r.titulo)}</b>${r.nota ? `<small>${esc(r.nota)}</small>` : ''}</button>${abrir(r.link)}</div>`).join('')}</div>` : vazio('Guarde imagens, links e estilos que inspiram você.'), { classe: 'larga', acao: botaoNovo('referencia') });
  }

  const tela = () => `<div class="grade" style="margin-bottom:16px">${blocoIdeia()}${blocoPerfil()}${blocoSemana()}${blocoProducao()}${blocoDesempenho()}${blocoReferencias()}</div>`;
  const listaDia = d => { const l = doDia(d); return l.length ? `<ul class="lista">${l.map(linha).join('')}</ul>` : ''; };
  const cartaoHoje = () => { const l = doDia(hoje()).filter(c => c.status !== 'publicado'); return l.length ? cartao('Conteúdo de hoje', `<ul class="lista">${l.map(linha).join('')}</ul>`) : ''; };

  const area = (n, v, linhas, ph = '') => `<textarea name="${n}" maxlength="20000" rows="${linhas}" placeholder="${ph}">${esc(v)}</textarea>`;
  const n0 = (n, v, x = '') => texto(n, v ? String(v) : '', `inputmode="numeric" autocomplete="off" ${x}`);
  const FORM = {
    conteudo: ['conteúdo', 'Novo', c => campo('Título ou ideia', texto('titulo', c.titulo, 'required maxlength="200"')) +
      `<div class="dupla">${campo('Etapa', `<select name="status">${opcoes(Object.entries(STATUS), c.status)}</select>`)}${campo('Data de publicação', texto('data', c.data, 'type="date"'))}</div>
      <div class="dupla">${campo('Frente', `<select name="frente">${opcoes([['', 'Decidir depois'], ...frentes()], c.frente)}</select>`)}${campo('Formato', `<select name="formato">${opcoes([['', 'Decidir depois'], ...Object.entries(FORMATOS)], c.formato)}</select>`)}</div>
      ${campo('Tema ou pilar', `${texto('tema', c.tema, 'maxlength="60" list="temas"')}<datalist id="temas">${[...new Set(todos().map(x => x.tema).filter(Boolean))].sort().map(t => `<option value="${esc(t)}">`).join('')}</datalist>`)}
      ${campo('Roteiro ou telas do carrossel', area('roteiro', c.roteiro, 7, 'Gancho&#10;Desenvolvimento&#10;Chamada final'))}${campo('Legenda', area('legenda', c.legenda, 4))}
      <div data-se="publicado">${campo('Link publicado', texto('link', c.link, 'inputmode="url" placeholder="https://"'))}<div class="dupla" style="margin-top:14px">${Object.entries(METRICAS).map(([k, n]) => campo(n, n0(k, c[k]))).join('')}</div></div>`],
    perfil: ['registro do perfil', 'Novo', p => campo('Rede', texto('rede', p.rede, 'required maxlength="30"')) + `<div class="dupla">${campo('Seguidores', n0('seguidores', p.seguidores, 'required'))}${campo('Data', texto('data', p.data, 'type="date" required'))}</div>`],
    referencia: ['referência', 'Nova', r => (r.id && r.temFoto ? `<img class="fotogrande" data-foto="${r.id}" alt="">` : '') + campo('Nome', texto('titulo', r.titulo, 'required maxlength="120"')) + campo('Link', texto('link', r.link, 'inputmode="url" placeholder="https://"')) + campo('O que chamou sua atenção?', area('nota', r.nota, 3)) + (r.id ? '' : campo('Imagem (opcional)', '<input type="file" name="arquivo" accept="image/*">'))],
    contconfig: ['minhas frentes', 'Ajustar', c => campo('Frente 1', texto('f1', c.f1, 'required maxlength="40"')) + campo('Frente 2', texto('f2', c.f2, 'required maxlength="40"')) + campo('Frente 3', texto('f3', c.f3, 'required maxlength="40"')) + campo('Conteúdos por semana (0 para não ter número)', n0('semana', c.semana))]
  };
  const ajustar = f => { f.querySelector('[data-se=publicado]').hidden = f.status.value !== 'publicado'; };
  const padrao = (tipo, dia) => ({
    conteudo: { status: dia ? 'desenvolvimento' : 'ideia', data: dia || '', frente: E.contFrente },
    perfil: { data: hoje(), rede: D.listar('perfil').at(-1)?.rede || 'Instagram' }, referencia: {}
  }[tipo]);

  const inteiros = (v, ks) => { for (const k of ks) { v[k] = lerNum(v[k]); if (!Number.isInteger(v[k])) return false; } return true; };
  const ERRO = { erro: 'Confira os números. Use só números inteiros.' }, ERRO_LINK = { erro: 'O link não parece válido. Confira o endereço.' };
  const PREPARAR = {
    conteudo(v, id) {
      if (!inteiros(v, Object.keys(METRICAS))) return ERRO;
      if (v.link && !(v.link = lerLink(v.link))) return ERRO_LINK;
      if (v.status === 'publicado' && (!v.data || v.data > hoje())) v.data = hoje();
      if (!id) v.criado = new Date().toISOString();
      E.contStatus = v.status;
      return { dados: v, id };
    },
    perfil(v, id) { v.rede = v.rede.trim(); if (!inteiros(v, ['seguidores'])) return ERRO; if (!v.rede) return { erro: 'Informe a rede.' }; E.rede = v.rede; return { dados: v, id }; },
    async referencia(v, id) {
      const { arquivo, ...dados } = v;
      if (dados.link && !(dados.link = lerLink(dados.link))) return ERRO_LINK;
      if (id) return { dados, id };
      const novo = crypto.randomUUID();
      dados.criado = new Date().toISOString(); dados.temFoto = !!arquivo?.size;
      if (dados.temFoto) await D.salvarFoto(novo, await reduzir(arquivo));
      return { dados, id: novo };
    },
    contconfig(v) { for (const k of ['f1', 'f2', 'f3']) if (!(v[k] = v[k].trim())) return { erro: 'Dê um nome para cada frente.' }; return inteiros(v, ['semana']) ? { dados: v, id: ID_CFG } : ERRO; }
  };

  async function excluir(tipo, id) {
    if (tipo !== 'referencia') return '';
    if (!confirm('Excluir esta referência?')) return 'recusado';
    await D.excluir(id); await D.apagarFoto(id);
    return 'feito';
  }

  const ACOES = {
    semCont: b => { E.semCont = somar(E.semCont, Number(b.dataset.n)); },
    contStatus: b => { E.contStatus = b.dataset.id; },
    contFrente: b => { E.contFrente = b.dataset.id; },
    rede: b => { E.rede = b.dataset.id; },
    avancar: async b => { const c = D.ler(b.dataset.id), status = ORDEM[ORDEM.indexOf(c.status) + 1]; if (status) await D.salvar('conteudo', { status, ...(status === 'publicado' && (!c.data || c.data > hoje()) ? { data: hoje() } : {}) }, c.id); }
  };

  return {
    tela, cartaoHoje, listaDia, FORM, PREPARAR, ACOES, ajustar, padrao, excluir,
    tem: d => doDia(d).length > 0,
    formConfig: () => ({ ...cfg(), id: '' }),
    novaIdeia: titulo => D.salvar('conteudo', { titulo, status: 'ideia', frente: E.contFrente, formato: '', data: '', criado: new Date().toISOString() }),
    naSemana: () => { const s = segunda(hoje()); return todos().filter(c => c.data >= s && c.data <= somar(s, 6)).length; }
  };
}
