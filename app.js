import * as D from './dados.js';
import { criar as criarFinancas, real } from './financas.js';
import { criar as criarFitness } from './fitness.js';
import { criar as criarConteudo } from './conteudo.js';
import { criar as criarDevocional } from './devocional.js';
import { criar as criarEvolucao } from './evolucao.js';
import { criar as criarSync } from './sync.js';
import { criar as criarPin } from './pin.js';

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const data = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
const hoje = () => iso(new Date());
const somar = (s, n) => { const d = data(s); d.setDate(d.getDate() + n); return iso(d); };
const segunda = s => somar(s, -((data(s).getDay() + 6) % 7));
const fmt = (s, o) => data(s).toLocaleDateString('pt-BR', o);
const curta = s => s === hoje() ? 'hoje' : s === somar(hoje(), 1) ? 'amanhã' : fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const num = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

const AREAS = {
  fitness: ['Fitness', '#c5deec'], financas: ['Finanças', '#d3e2cd'], conteudo: ['Conteúdo', '#f3cbbf'],
  devocional: ['Devocional', '#f8e6a6'], geral: ['Vida', '#e9dfd0']
};
const area = a => AREAS[a] || AREAS.geral;
const ponto = a => `<i class="ponto" style="--cor:${area(a)[1]}"></i>`;

const I = {
  hoje: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  areas: '<rect x="3" y="3" width="8" height="10" rx="3"/><rect x="13" y="3" width="8" height="6" rx="3"/><rect x="3" y="15" width="8" height="6" rx="3"/><rect x="13" y="11" width="8" height="10" rx="3"/>',
  evolucao: '<path d="M3 18c5 0 5-8 9-8s4-5 9-5"/><path d="M16 5h5v5"/>',
  mais: '<path d="M12 5v14M5 12h14"/>', check: '<path d="m5 12 5 5 9-10"/>',
  estrela: '<path d="m12 3 2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.500l6.300-.8z"/>',
  ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.500-3.500L3 10M3 4v6h6M4 13a8 8 0 0 0 14.500 3.500L21 14M21 20v-6h-6"/>',
  antes: '<path d="m15 5-7 7 7 7"/>', depois: '<path d="m9 5 7 7-7 7"/>'
};
const ico = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

let tempoAviso;
function avisar(t) {
  const a = $('#aviso'); a.textContent = t;
  // Reabrir como popover deixa o aviso por cima de qualquer janela aberta.
  if (a.showPopover) { if (a.matches(':popover-open')) a.hidePopover(); a.showPopover(); }
  a.classList.add('ver');
  clearTimeout(tempoAviso); tempoAviso = setTimeout(() => { a.classList.remove('ver'); a.hidePopover?.(); }, 3500);
}

/* ---------- regras ---------- */
const ID_CONFIG = D.idFixo('config');
const config = () => D.ler(ID_CONFIG) || {};
const visivel = a => !(config().ocultas || []).includes(a);
const lista = tipo => D.listar(tipo).filter(x => visivel(x.area));
const ID_CHECK = (h, d) => D.idFixo(`check:${h}:${d}`);
const ID_DIA = d => D.idFixo(`dia:${d}`);
const cumpriu = (h, d) => !!D.ler(ID_CHECK(h, d))?.feito;
const habitosDo = d => lista('habito').filter(h => !h.pausado && h.dias.includes(data(d).getDay()) && h.desde <= d)
  .sort((a, b) => a.nome.localeCompare(b.nome));

function ocorre(e, d) {
  if (d < e.data || (e.ate && d > e.ate)) return false;
  if (d === e.data || e.repete === 'diaria') return true;
  if (e.repete === 'semanal') return data(d).getDay() === data(e.data).getDay();
  if (e.repete === 'mensal') {
    const x = data(d), ultimo = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
    return x.getDate() === Math.min(data(e.data).getDate(), ultimo);
  }
  return false;
}
const eventosDo = d => lista('evento').filter(e => ocorre(e, d)).sort((a, b) => (a.inicio || '').localeCompare(b.inicio || ''));
const ordemTarefa = (a, b) => (a.data || '9999').localeCompare(b.data || '9999') || a.titulo.localeCompare(b.titulo);

const refDe = (periodo, d) => periodo === 'ano' ? d.slice(0, 4) : periodo === 'mes' ? d.slice(0, 7) : segunda(d);
function intervalo(m) {
  if (m.periodo === 'ano') return [`${m.ref}-01-01`, `${m.ref}-12-31`];
  if (m.periodo === 'mes') { const [a, n] = m.ref.split('-').map(Number); return [`${m.ref}-01`, iso(new Date(a, n, 0))]; }
  return [m.ref, somar(m.ref, 6)];
}
const nomePeriodo = m => m.periodo === 'ano' ? m.ref : m.periodo === 'mes' ? fmt(m.ref + '-01', { month: 'long', year: 'numeric' })
  : `semana de ${fmt(m.ref, { day: 'numeric', month: 'short' })}`;
const filhas = m => lista('meta').filter(x => x.paiId === m.id);

function progresso(m) {
  let atual, alvo = Number(m.alvo) || 1, texto;
  if (m.modo === 'submetas') {
    const f = filhas(m);
    const p = f.length ? f.reduce((s, x) => s + progresso(x).p, 0) / f.length : 0;
    return { p, texto: f.length ? `${Math.round(p * 100)}% · ${plural(f.length, 'meta ligada', 'metas ligadas')}` : 'Ligue metas menores a esta' };
  }
  if (['habito', 'treinos', 'capitulos', 'publicados'].includes(m.modo)) {
    const [de, ate] = intervalo(m);
    const [itens, um, varios] = {
      habito: () => [D.listar('check').filter(c => c.habitoId === m.habitoId && c.feito), 'vez', 'vezes'],
      treinos: () => [D.listar('treino'), 'treino', 'treinos'],
      capitulos: () => [D.listar('leitura'), 'capítulo', 'capítulos'],
      publicados: () => [D.listar('conteudo').filter(c => c.status === 'publicado'), 'conteúdo', 'conteúdos']
    }[m.modo]();
    atual = itens.filter(c => c.data >= de && c.data <= ate).length;
    texto = `${atual} de ${plural(alvo, um, varios)}`;
  } else {
    atual = Number(m.atual) || 0;
    texto = `${num(atual)} de ${num(alvo)} ${m.unidade || ''}`;
  }
  return { p: Math.max(0, Math.min(1, atual / alvo)), texto };
}

/* ---------- pedaços de tela ---------- */
const vazio = t => `<p class="vazio">${t}</p>`;
const botaoNovo = (tipo, rotulo = 'Adicionar', extra = '') => `<button class="link" data-acao="novo" data-tipo="${tipo}" ${extra}>${rotulo}</button>`;
const cartao = (titulo, corpo, { acao = '', classe = '' } = {}) => `<section class="cartao ${classe}"><header><h2>${titulo}</h2>${acao}</header>${corpo}</section>`;

function linhaTarefa(t, comEstrela = true) {
  const atrasada = !t.feita && t.data && t.data < hoje();
  const pri = t.prioridadeEm === hoje();
  const info = [area(t.area)[0], t.data && (atrasada ? `atrasada, era ${curta(t.data)}` : curta(t.data))].filter(Boolean).join(' · ');
  return `<li class="${t.feita ? 'feita' : ''} ${atrasada ? 'atrasada' : ''}">
    <button class="check" data-acao="feita" data-id="${t.id}" aria-pressed="${!!t.feita}" aria-label="Concluir ${esc(t.titulo)}"><i>${ico('check')}</i></button>
    <button class="item" data-acao="editar" data-tipo="tarefa" data-id="${t.id}"><span>${esc(t.titulo)}</span><small>${esc(info)}</small></button>
    ${comEstrela && !t.feita ? `<button class="estrela" data-acao="prioridade" data-id="${t.id}" aria-pressed="${pri}" aria-label="Prioridade de hoje: ${esc(t.titulo)}">${ico('estrela')}</button>` : ''}</li>`;
}
const linhaEvento = (e, d) => `<li><span class="hora">${esc(e.inicio || 'Dia')}</span>${ponto(e.area)}
  <button class="item" data-acao="editar" data-tipo="evento" data-id="${e.id}"><span>${esc(e.titulo)}</span>
  <small>${esc([d && curta(d), e.fim && `até ${e.fim}`, e.nota].filter(Boolean).join(' · '))}</small></button></li>`;

function linhaMeta(m, comFilhas = false) {
  const { p, texto } = progresso(m), f = comFilhas ? filhas(m).sort((a, b) => a.ref.localeCompare(b.ref)) : [];
  const manual = m.modo === 'manual';
  return `<div class="meta"><div class="linha">
    <button class="item" data-acao="editar" data-tipo="meta" data-id="${m.id}"><span>${esc(m.titulo)}</span><small>${esc(`${nomePeriodo(m)} · ${texto}`)}</small></button>
    ${manual ? `<button class="passo" data-acao="passo" data-n="-1" data-id="${m.id}" aria-label="Diminuir ${esc(m.titulo)}">−</button><button class="passo" data-acao="passo" data-n="1" data-id="${m.id}" aria-label="Aumentar ${esc(m.titulo)}">+</button>` : ''}
    <strong>${Math.round(p * 100)}%</strong></div>
    <div class="barra"><i style="width:${p * 100}%"></i></div>
    ${f.length ? `<div class="sub">${f.map(x => linhaMeta(x, true)).join('')}</div>` : ''}</div>`;
}

const pilulaHabito = (h, d) => `<button class="pilula habito" data-acao="check" data-id="${h.id}" data-dia="${d}" aria-pressed="${cumpriu(h.id, d)}">${esc(h.nome)}</button>`;

/* ---------- telas ---------- */
const E = { aba: 'hoje', filtro: '', mes: hoje().slice(0, 7), dia: hoje(), concluidas: false };

function filtros() {
  const op = [['', 'Tudo'], ...Object.entries(AREAS).filter(([k]) => visivel(k)).map(([k, v]) => [k, v[0]])];
  return `<div class="pilulas filtros" role="group" aria-label="Filtrar por área">${op.map(([k, n]) =>
    `<button class="pilula" data-acao="filtro" data-id="${k}" aria-pressed="${E.filtro === k}">${n}</button>`).join('')}</div>`;
}
const filtrar = l => E.filtro ? l.filter(x => (x.area || 'geral') === E.filtro) : l;

const HUMOR = ['Em paz', 'Animada(o)', 'Cansada(o)', 'Ansiosa(o)', 'Grata(o)'];

function telaHoje() {
  const d = hoje(), h = new Date().getHours(), c = config();
  const oi = h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const tarefas = lista('tarefa').sort(ordemTarefa);
  const pri = tarefas.filter(t => t.prioridadeEm === d);
  const pend = tarefas.filter(t => !t.feita && t.prioridadeEm !== d && t.data && t.data <= d);
  const ev = eventosDo(d), hab = habitosDo(d), dia = D.ler(ID_DIA(d)) || {};
  const metas = lista('meta').filter(m => m.periodo === 'mes' && m.ref === d.slice(0, 7));
  const prox = [];
  for (let i = 1; i <= 7; i++) { const x = somar(d, i); eventosDo(x).forEach(e => prox.push(linhaEvento(e, x))); }
  const contasHoje = visivel('financas') ? fin.pendentes() : [];
  const ultimo = localStorage.getItem('central-backup');
  const lembrar = !sync.conectado() && D.total() > 15 && (!ultimo || Date.now() - Date.parse(ultimo) > 7 * 864e5);

  return `<div class="topo"><div><p class="sobre">${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    <h1>${oi}${c.nome ? `, ${esc(c.nome)}` : ''}</h1></div>
    <span style="display:flex;gap:8px"><button class="redondo" data-acao="syncBotao" aria-label="Sincronizar celular e computador">${ico('sync')}</button>
    <button class="redondo" data-acao="ajustes" aria-label="Ajustes e backup">${ico('ajustes')}</button></span></div>
  <div class="grade">
  ${!c.nome ? cartao('Deixe com a sua cara', `<p>Diga como quer ser chamada(o) e escolha as áreas que fazem sentido para você.</p><p style="margin-top:14px"><button class="botao" data-acao="ajustes">Personalizar</button></p>`, { classe: 'ceu larga' }) : ''}
  ${evo.cartoesHoje()}
  ${cartao('Três prioridades', `${pri.length ? `<ul class="lista">${pri.map(t => linhaTarefa(t)).join('')}</ul>` : vazio('O que faria o dia valer a pena?')}
    ${pri.length < 3 ? `<form class="rapido" data-form="prioridade"><input name="titulo" maxlength="200" required aria-label="Nova prioridade" placeholder="Escreva uma prioridade"><button class="botao">Incluir</button></form>` : ''}`, { classe: 'destaque' })}
  ${cartao('Agenda de hoje', ev.length ? `<ul class="lista">${ev.map(e => linhaEvento(e)).join('')}</ul>` : vazio('Nenhum compromisso hoje.'), { acao: botaoNovo('evento') })}
  ${cartao('Hábitos de hoje', hab.length ? `<div class="pilulas">${hab.map(x => pilulaHabito(x, d)).join('')}</div>` : vazio('Escolha um hábito pequeno para começar.'), { acao: botaoNovo('habito') })}
  ${cartao('Precisa de atenção', pend.length ? `<ul class="lista">${pend.slice(0, 6).map(t => linhaTarefa(t)).join('')}</ul>${pend.length > 6 ? `<button class="link" data-acao="aba" data-id="areas">Ver todas</button>` : ''}` : vazio('Nada atrasado nem vencendo hoje.'), { acao: botaoNovo('tarefa') })}
  ${visivel('devocional') ? dev.cartaoHoje() : ''}
  ${visivel('fitness') ? fit.cartaoHoje() : ''}
  ${visivel('conteudo') ? cont.cartaoHoje() : ''}
  ${contasHoje.length ? cartao('Contas da semana', fin.listaContas(contasHoje)) : ''}
  ${cartao('Como você está?', `<div class="pilulas" style="margin-bottom:12px">${HUMOR.map(x => `<button class="pilula" data-acao="humor" data-id="${x}" aria-pressed="${dia.humor === x}">${x}</button>`).join('')}</div>
    <textarea id="diario" data-dia="${d}" maxlength="5000" aria-label="Como estou e o que quero priorizar" placeholder="Escreva como está se sentindo e o que quer priorizar.">${esc(dia.texto)}</textarea>`, { classe: 'ceu' })}
  ${cartao('Metas do mês', metas.length ? metas.map(m => linhaMeta(m)).join('') : vazio('Nenhuma meta para este mês.'), { acao: botaoNovo('meta') })}
  ${cartao('Próximos dias', prox.length ? `<ul class="lista">${prox.slice(0, 6).join('')}</ul>` : vazio('A próxima semana está livre.'))}
  ${lembrar ? cartao('Hora do backup', `<p>Seus registros ficam só neste aparelho. Guarde uma cópia toda semana ou entre em uma conta.</p><p class="pilulas" style="margin-top:14px"><button class="botao" data-acao="exportar">Baixar backup</button><button class="botao claro" data-acao="ajustes">Usar uma conta</button></p>`) : ''}
  <section class="larga"><h2 style="margin:12px 0">Suas áreas</h2>${cartoesAreas()}</section></div>`;
}

function cartoesAreas() {
  const ini = segunda(hoje());
  const checks = D.listar('check').filter(c => c.feito && c.data >= ini), livre = visivel('financas') ? fin.livre() : null;
  return `<div class="areas">${Object.entries(AREAS).filter(([k]) => k !== 'geral' && visivel(k)).map(([k, [n, cor]]) => {
    const hs = new Set(lista('habito').filter(h => h.area === k).map(h => h.id));
    const q = checks.filter(c => hs.has(c.habitoId)).length, ab = lista('tarefa').filter(t => t.area === k && !t.feita).length;
    return `<button class="area" style="--cor:${cor}" data-acao="area" data-id="${k}"><b>${n}</b><span>
      <small>${k === 'devocional' ? plural(q, 'momento', 'momentos') : plural(q, 'hábito cumprido', 'hábitos cumpridos')} na semana</small>
      <small>${plural(ab, 'tarefa aberta', 'tarefas abertas')}</small>${k === 'financas' && livre !== null ? `<small>${livre >= 0 ? `${real(livre)} para gastar` : `${real(-livre)} acima do orçamento`}</small>` : ''}${k === 'conteudo' ? `<small>${plural(cont.naSemana(), 'conteúdo', 'conteúdos')} nesta semana</small>` : ''}</span></button>`;
  }).join('')}</div>`;
}

function telaCalendario() {
  const [a, m] = E.mes.split('-').map(Number), primeiro = `${E.mes}-01`, n = new Date(a, m, 0).getDate();
  const vagas = (data(primeiro).getDay() + 6) % 7;
  const tarefas = filtrar(lista('tarefa')).filter(t => t.data);
  const contas = visivel('financas') && (!E.filtro || E.filtro === 'financas') ? fin.contas(E.mes) : [];
  const verFit = visivel('fitness') && (!E.filtro || E.filtro === 'fitness'), treinos = verFit ? fit.treinosDoDia(E.dia) : '';
  const ver = k => visivel(k) && (!E.filtro || E.filtro === k), encontros = ver('devocional') ? dev.datas() : new Set();
  const pubs = ver('conteudo') ? cont.listaDia(E.dia) : '', devs = ver('devocional') ? dev.listaDia(E.dia) : '';
  let dias = '<span></span>'.repeat(vagas);
  for (let i = 1; i <= n; i++) {
    const d = `${E.mes}-${String(i).padStart(2, '0')}`;
    const itens = [...filtrar(eventosDo(d)), ...tarefas.filter(t => t.data === d && !t.feita), ...contas.filter(c => c.vence === d && !c.pago).map(() => ({ area: 'financas' })), ...(verFit ? fit.planosDo(d).map(() => ({ area: 'fitness' })) : []),
      ...(ver('conteudo') && cont.tem(d) ? [{ area: 'conteudo' }] : []), ...(encontros.has(d) ? [{ area: 'devocional' }] : [])];
    const cores = [...new Set(itens.map(x => x.area))].slice(0, 5);
    dias += `<button class="dia ${d === hoje() ? 'hoje' : ''}" data-acao="dia" data-id="${d}" aria-pressed="${E.dia === d}" aria-label="${fmt(d, { day: 'numeric', month: 'long' })}, ${plural(itens.length, 'item', 'itens')}">${i}<span class="pontos">${cores.map(ponto).join('')}</span></button>`;
  }
  const ev = filtrar(eventosDo(E.dia)), ts = tarefas.filter(t => t.data === E.dia), hs = filtrar(habitosDo(E.dia)), cd = contas.filter(c => c.vence === E.dia);
  return `<div class="topo"><h1>Calendário</h1></div>${filtros()}<div class="grade">
    ${cartao(fmt(primeiro, { month: 'long', year: 'numeric' }), `<div class="mes">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(x => `<span class="sem">${x}</span>`).join('')}${dias}</div>`,
      { acao: `<span style="display:flex;gap:6px"><button class="redondo" data-acao="mes" data-n="-1" aria-label="Mês anterior">${ico('antes')}</button><button class="redondo" data-acao="mes" data-n="1" aria-label="Próximo mês">${ico('depois')}</button></span>` })}
    ${cartao(fmt(E.dia, { weekday: 'long', day: 'numeric', month: 'long' }), (ev.length || ts.length ? `<ul class="lista">${ev.map(e => linhaEvento(e)).join('')}${ts.map(t => linhaTarefa(t, false)).join('')}</ul>` : cd.length || treinos || pubs || devs ? '' : vazio('Nada marcado neste dia.'))
      + (treinos ? `<h3 style="margin:14px 0 4px">Treinos</h3>${treinos}` : '')
      + (pubs ? `<h3 style="margin:14px 0 4px">Conteúdo</h3>${pubs}` : '')
      + (devs ? `<h3 style="margin:14px 0 4px">Devocional</h3>${devs}` : '')
      + (cd.length ? `<h3 style="margin:14px 0 4px">Contas</h3>${fin.listaContas(cd)}` : '')
      + (hs.length && E.dia <= hoje() ? `<h3 style="margin:18px 0 10px">Hábitos</h3><div class="pilulas">${hs.map(x => pilulaHabito(x, E.dia)).join('')}</div>` : ''),
      { acao: botaoNovo('evento', 'Adicionar', `data-dia="${E.dia}"`) })}</div>`;
}

function telaAreas() {
  const t = filtrar(lista('tarefa')).sort(ordemTarefa), ab = t.filter(x => !x.feita);
  const fe = t.filter(x => x.feita).sort((a, b) => (b.feitaEm || '').localeCompare(a.feitaEm || ''));
  const hs = filtrar(lista('habito')).sort((a, b) => a.nome.localeCompare(b.nome)), ms = filtrar(lista('meta'));
  const D7 = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  return `<div class="topo"><h1>${E.filtro ? area(E.filtro)[0] : 'Áreas'}</h1></div>${filtros()}${{ financas: fin, fitness: fit, conteudo: cont, devocional: dev }[E.filtro]?.tela() || ''}<div class="grade">
    ${cartao('Tarefas', (ab.length ? `<ul class="lista">${ab.map(x => linhaTarefa(x)).join('')}</ul>` : vazio('Nenhuma tarefa aberta.'))
      + (fe.length ? `<p style="margin-top:14px"><button class="link" data-acao="concluidas" aria-expanded="${E.concluidas}">${E.concluidas ? 'Ocultar' : 'Ver'} concluídas (${fe.length})</button></p>${E.concluidas ? `<ul class="lista">${fe.slice(0, 50).map(x => linhaTarefa(x)).join('')}</ul>` : ''}` : ''), { acao: botaoNovo('tarefa') })}
    ${cartao('Hábitos', hs.length ? `<ul class="lista">${hs.map(h => `<li>${ponto(h.area)}<button class="item" data-acao="editar" data-tipo="habito" data-id="${h.id}"><span>${esc(h.nome)}</span><small>${h.pausado ? 'Pausado' : h.dias.length === 7 ? 'Todos os dias' : h.dias.map(i => D7[i]).join(', ')}</small></button></li>`).join('')}</ul>` : vazio('Nenhum hábito nesta área.'), { acao: botaoNovo('habito') })}
    ${cartao('Metas', ms.length ? ms.sort((a, b) => a.ref.localeCompare(b.ref)).map(m => linhaMeta(m)).join('') : vazio('Nenhuma meta nesta área.'), { acao: botaoNovo('meta'), classe: 'larga' })}</div>`;
}

function panorama() {
  const metas = lista('meta'), ids = new Set(metas.map(m => m.id));
  const raiz = metas.filter(m => !m.paiId || !ids.has(m.paiId)).sort((a, b) => a.ref.slice(0, 4).localeCompare(b.ref.slice(0, 4)) || a.ref.length - b.ref.length || a.ref.localeCompare(b.ref));
  const hs = lista('habito').filter(h => !h.pausado), contam = new Set(hs.filter(h => h.area !== 'devocional').map(h => h.id));
  const checks = D.listar('check').filter(c => c.feito && contam.has(c.habitoId));
  const sem = [];
  for (let i = 7; i >= 0; i--) { const s = somar(segunda(hoje()), -7 * i), f = somar(s, 6); sem.push([s, checks.filter(c => c.data >= s && c.data <= f).length]); }
  const max = Math.max(1, ...sem.map(x => x[1]));
  const habito = h => {
    let feitos = 0, esperados = 0, p = '';
    for (let i = 27; i >= 0; i--) {
      const d = somar(hoje(), -i), sim = cumpriu(h.id, d), era = h.desde <= d && h.dias.includes(data(d).getDay());
      if (era) { esperados++; if (sim) feitos++; }
      p += `<i class="${sim ? 'sim' : era ? '' : 'folga'}"></i>`;
    }
    const txt = h.area === 'devocional' ? plural(feitos, 'momento', 'momentos') : `${feitos} de ${plural(esperados, 'dia', 'dias')}`;
    return `<div><h3>${esc(h.nome)} <span class="vazio" style="font-weight:400">· ${txt}</span></h3><div class="pontinhos" role="img" aria-label="${txt} nas últimas quatro semanas">${p}</div></div>`;
  };
  return `<div class="grade">
    ${cartao('Metas', raiz.length ? raiz.map(m => linhaMeta(m, true)).join('') : vazio('Comece por uma meta do ano e divida em metas do mês e da semana.'), { acao: botaoNovo('meta'), classe: 'larga' })}
    ${cartao('Constância em quatro semanas', hs.length ? hs.map(habito).join('') : vazio('Seus hábitos aparecem aqui.'))}
    ${cartao('Hábitos cumpridos por semana', checks.length ? `<div class="colunas">${sem.map(([s, n]) => `<div>${n}<i style="height:${n / max * 75}%"></i>${fmt(s, { day: '2-digit', month: '2-digit' })}</div>`).join('')}</div>${hs.some(h => h.area === 'devocional') ? '<p class="vazio" style="margin-top:12px">O Devocional fica fora desta conta.</p>' : ''}` : vazio('O gráfico começa quando você marcar o primeiro hábito.'))}</div>`;
}

const TELAS = { hoje: ['Hoje', telaHoje], calendario: ['Calendário', telaCalendario], areas: ['Áreas', telaAreas], evolucao: ['Evolução', () => evo.tela(panorama)] };

let diaDesenhado, iniciado = false;
function desenhar() {
  if (!iniciado) return;
  const f = document.activeElement, chave = f?.dataset?.acao && !f.closest('dialog') ? ['acao', 'id', 'n', 'dia', 'tipo'].filter(k => f.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(f.dataset[k])}"]`).join('') : '';
  const abas = Object.entries(TELAS).map(([k, [n]]) => `<button data-acao="aba" data-id="${k}" ${E.aba === k ? 'aria-current="page"' : ''}>${ico(k)}<span>${n}</span></button>`);
  abas.splice(2, 0, `<button class="mais" data-acao="mais" aria-label="Adicionar">${ico('mais')}<span>Adicionar</span></button>`);
  $('#nav').innerHTML = `<div class="marca">Minha Central</div>${abas.join('')}`;
  $('#tela').innerHTML = TELAS[E.aba][1]();
  diaDesenhado = hoje();
  fit.mostrarFotos();
  if (chave) document.querySelector(chave)?.focus({ preventScroll: true });
}

/* ---------- formulários ---------- */
const opArea = () => Object.entries(AREAS).filter(([k]) => visivel(k)).map(([k, v]) => [k, v[0]]);
const opcoes = (l, v) => l.map(([k, n]) => `<option value="${esc(k)}" ${k === (v ?? '') ? 'selected' : ''}>${esc(n)}</option>`).join('');
const campo = (rot, html) => `<label>${rot}${html}</label>`;
const texto = (n, v, x = '') => `<input name="${n}" value="${esc(v)}" ${x}>`;
const selArea = v => campo('Área', `<select name="area">${opcoes(opArea(), v)}</select>`);

const fin = criarFinancas({ D, esc, hoje, somar, fmt, plural, cartao, vazio, botaoNovo, ico, campo, texto, opcoes, E });
const fit = criarFitness({ D, esc, hoje, somar, data, segunda, fmt, plural, cartao, vazio, botaoNovo, ico, campo, texto, opcoes, E, fin, real });
const base = { D, esc, hoje, somar, data, segunda, fmt, plural, cartao, vazio, botaoNovo, ico, campo, texto, opcoes, E };
const cont = criarConteudo(base), dev = criarDevocional(base);
const evo = criarEvolucao({ ...base, iso, HUMOR, lista, visivel, progresso, nomePeriodo, linhaMeta, fin, dev });
const sync = criarSync({ D, esc, campo, texto, avisar, aoMudar: () => { if (!ocupado()) desenhar(); } });
const pin = criarPin({ esc, campo, avisar, sync });
const PREPARAR = { ...fin.PREPARAR, ...fit.PREPARAR, ...cont.PREPARAR, ...dev.PREPARAR, ...evo.PREPARAR };

const FORM = {
  ...fin.FORM, ...fit.FORM, ...cont.FORM, ...dev.FORM, ...evo.FORM,
  tarefa: ['tarefa', 'Nova', t => campo('O que precisa ser feito?', texto('titulo', t.titulo, 'required maxlength="200"')) +
    `<div class="dupla">${selArea(t.area)}${campo('Prazo', texto('data', t.data, 'type="date"'))}</div>`],
  evento: ['compromisso', 'Novo', e => campo('Compromisso', texto('titulo', e.titulo, 'required maxlength="200"')) +
    `<div class="dupla">${campo('Data', texto('data', e.data, 'type="date" required'))}${selArea(e.area)}</div>
     <div class="dupla">${campo('Começa', texto('inicio', e.inicio, 'type="time"'))}${campo('Termina', texto('fim', e.fim, 'type="time"'))}</div>
     <div class="dupla">${campo('Repete', `<select name="repete">${opcoes([['', 'Não repete'], ['diaria', 'Todo dia'], ['semanal', 'Toda semana'], ['mensal', 'Todo mês']], e.repete)}</select>`)}
     ${campo('Repete até', texto('ate', e.ate, 'type="date"'))}</div>` + campo('Observação', texto('nota', e.nota, 'maxlength="500"'))],
  habito: ['hábito', 'Novo', h => campo('Hábito', texto('nome', h.nome, 'required maxlength="80" placeholder="Ex.: beber 2 litros de água"')) + selArea(h.area) +
    `<fieldset><legend>Dias</legend><div class="dias">${[[1, 'Seg'], [2, 'Ter'], [3, 'Qua'], [4, 'Qui'], [5, 'Sex'], [6, 'Sáb'], [0, 'Dom']].map(([i, n]) =>
      `<label class="marcar"><input type="checkbox" name="dias" value="${i}" ${(h.dias || [0, 1, 2, 3, 4, 5, 6]).includes(i) ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset>
    ${h.id ? `<label class="marcar"><input type="checkbox" name="pausado" ${h.pausado ? 'checked' : ''}>Pausar este hábito</label>` : ''}`],
  meta: ['meta', 'Nova', m => {
    const temFilhas = m.id && D.listar('meta').some(x => x.paiId === m.id);
    return campo('O que você quer alcançar?', texto('titulo', m.titulo, 'required maxlength="200"')) +
      `<div class="dupla">${campo('Período', `<select name="periodo" ${temFilhas ? 'disabled' : ''}>${opcoes([['ano', 'Ano'], ['mes', 'Mês'], ['semana', 'Semana']], m.periodo)}</select>`)}
       ${campo('Data no período', texto('dataRef', m.ref ? intervalo(m)[0] : m.dataRef, 'type="date" required'))}</div>${selArea(m.area)}
       <div data-se="pai">${campo('Faz parte de', `<select name="paiId" data-valor="${esc(m.paiId)}"></select>`)}</div>
       ${campo('Como medir', `<select name="modo">${opcoes([['manual', 'Eu atualizo o número'], ['habito', 'Contar um hábito'], ['treinos', 'Contar treinos feitos'], ['publicados', 'Contar conteúdos publicados'], ['capitulos', 'Contar capítulos lidos'], ['submetas', 'Média das metas ligadas']], m.modo)}</select>`)}
       <div data-se="habito">${campo('Hábito', `<select name="habitoId">${opcoes(lista('habito').map(h => [h.id, h.nome]), m.habitoId)}</select>`)}</div>
       <div class="dupla" data-se="alvo">${campo('Alvo', texto('alvo', m.alvo ?? 1, 'type="number" min="0.01" step="any" required'))}
       <div data-se="manual">${campo('Unidade', texto('unidade', m.unidade, 'maxlength="20" placeholder="livros, kg, R$"'))}</div></div>
       <div data-se="manual">${campo('Valor atual', texto('atual', m.atual ?? 0, 'type="number" step="any"'))}</div>`;
  }]
};

function ajustarMeta(f) {
  const p = f.periodo.value, modo = f.modo.value, sel = f.paiId;
  const maiores = lista('meta').filter(m => p === 'mes' ? m.periodo === 'ano' : p === 'semana' && m.periodo !== 'semana');
  const v = sel.value || sel.dataset.valor;
  sel.innerHTML = opcoes([['', 'Nenhuma'], ...maiores.map(m => [m.id, `${m.titulo} (${nomePeriodo(m)})`])], v);
  const sub = f.modo.querySelector('[value=submetas]'); sub.disabled = p === 'semana';
  const mostrar = { pai: p !== 'ano', habito: modo === 'habito', manual: modo === 'manual', alvo: modo !== 'submetas' };
  f.querySelectorAll('[data-se]').forEach(x => { x.hidden = !mostrar[x.dataset.se]; });
  f.alvo.disabled = !mostrar.alvo;
}

const AJUSTAR = { meta: ajustarMeta, lancamento: fin.ajustar, refeicao: fit.ajustar, conteudo: cont.ajustar, oracao: dev.ajustar };

function abrirForm(tipo, obj) {
  const [nome, novo, corpo] = FORM[tipo];
  $('#janela').innerHTML = `<h2>${obj.id ? 'Editar' : novo} ${nome}</h2><form data-form="item" data-tipo="${tipo}" data-id="${obj.id || ''}">${corpo(obj)}
    <div class="acoes">${obj.id ? `<button type="button" class="botao perigo" data-acao="excluir" data-id="${obj.id}">Excluir</button>` : ''}
    <button type="button" class="botao claro" data-acao="fechar">Cancelar</button><button class="botao">Salvar</button></div></form>`;
  AJUSTAR[tipo]?.($('#janela form'));
  fit.mostrarFotos();
  if (!$('#janela').open) $('#janela').showModal();
  if (!obj.id) $('#janela form input:not([type=hidden])')?.focus();
}

function novo(tipo, dia, id) {
  const a = E.aba !== 'hoje' && E.filtro ? E.filtro : 'geral', d = dia || hoje();
  abrirForm(tipo, { tarefa: { area: a }, evento: { area: a, data: d }, habito: { area: a }, meta: { area: a, periodo: 'mes', dataRef: d, modo: 'manual' } }[tipo] || fin.padrao(tipo, dia, id) || fit.padrao(tipo, dia) || cont.padrao(tipo, dia) || dev.padrao(tipo) || evo.padrao(tipo, dia, id));
}

function abrirAjustes() {
  const c = config();
  $('#janela').innerHTML = `<h2>Ajustes</h2><form data-form="ajustes">${campo('Como quer ser chamada(o)?', texto('nome', c.nome, 'maxlength="40"'))}
    <fieldset><legend>Áreas que quero ver</legend><div class="dias">${Object.entries(AREAS).filter(([k]) => k !== 'geral').map(([k, v]) =>
      `<label class="marcar"><input type="checkbox" name="areas" value="${k}" ${visivel(k) ? 'checked' : ''}>${v[0]}</label>`).join('')}</div></fieldset>
    <p class="vazio">Ocultar uma área não apaga os registros dela.</p>
    <div class="acoes"><button type="button" class="botao claro" data-acao="fechar">Cancelar</button><button class="botao">Salvar</button></div></form>
    ${sync.blocoAjustes()}${pin.blocoAjustes()}
    <h3 style="margin:24px 0 6px">Backup</h3><p class="vazio" style="margin-bottom:12px">O arquivo não tem senha: guarde em lugar seguro.</p>
    <div class="pilulas"><button class="botao claro" data-acao="exportar">Baixar backup</button><button class="botao claro" data-acao="importar">Restaurar backup</button></div>
    <input type="file" id="arquivo" accept=".json,application/json" hidden>`;
  $('#janela').showModal();
}

/* ---------- ações ---------- */
const ACOES = {
  ...Object.fromEntries(Object.entries({ ...fin.ACOES, ...fit.ACOES, ...cont.ACOES, ...dev.ACOES, ...evo.ACOES }).map(([k, f]) => [k, async b => { await f(b); desenhar(); }])),
  ...sync.ACOES, ...pin.ACOES,
  orcamento: () => abrirForm('orcamento', { mes: E.mesFin }),
  orcamentoMes: () => abrirForm('orcamento', { mes: hoje().slice(0, 7) }),
  gastoMercado: () => abrirForm('lancamento', { natureza: 'despesa', data: hoje(), titulo: 'Mercado', categoriaId: D.idFixo('cat:Mercado') }),
  fitconfig: () => abrirForm('fitconfig', fit.formConfig()),
  contconfig: () => abrirForm('contconfig', cont.formConfig()),
  plano: () => abrirForm('plano', dev.formPlano()),
  responder: b => { abrirForm('oracao', { ...D.ler(b.dataset.id), respondida: true }); $('#janela [name=resposta]').focus(); },
  saldo: () => abrirForm('finconfig', fin.formSaldo()),
  revisar: () => abrirForm('revisao', evo.formRevisao()),
  fecharMes: () => abrirForm('fechamento', evo.formFechamento()),
  escreverAno: () => abrirForm('ano', evo.formAno()),
  metaSemana: b => abrirForm('meta', { area: 'geral', periodo: 'semana', dataRef: b.dataset.dia, modo: 'manual' }),
  aba: async b => { await guardarDiario(); E.aba = b.dataset.id; if (E.aba === 'hoje') E.filtro = ''; desenhar(); scrollTo(0, 0); },
  area: async b => { await guardarDiario(); E.aba = 'areas'; E.filtro = b.dataset.id; desenhar(); scrollTo(0, 0); },
  filtro: b => { E.filtro = b.dataset.id; desenhar(); },
  dia: b => { E.dia = b.dataset.id; desenhar(); },
  mes: b => { const [a, m] = E.mes.split('-').map(Number); E.mes = iso(new Date(a, m - 1 + Number(b.dataset.n), 1)).slice(0, 7); E.dia = E.mes === hoje().slice(0, 7) ? hoje() : E.mes + '-01'; desenhar(); },
  concluidas: () => { E.concluidas = !E.concluidas; desenhar(); },
  mais: () => {
    $('#janela').innerHTML = `<h2>O que vamos registrar?</h2><div class="escolhas">${[['tarefa', 'Tarefa', '#f8e6a6'], ['evento', 'Compromisso', '#c5deec'], ['habito', 'Hábito', '#d3e2cd'], ['meta', 'Meta', '#f3cbbf'], ...(visivel('financas') ? [['lancamento', 'Gasto ou receita', '#e9dfd0']] : []), ...(visivel('fitness') ? [['refeicao', 'Refeição', '#c5deec'], ['treino', 'Treino feito', '#d3e2cd'], ['medida', 'Peso e medidas', '#f8e6a6']] : []),
      ...(visivel('conteudo') ? [['conteudo', 'Ideia de conteúdo', '#f3cbbf']] : []), ...(visivel('devocional') ? [['devocional', 'Diário devocional', '#f8e6a6'], ['oracao', 'Oração', '#e9dfd0']] : []), ['memoria', 'Memória', '#c5deec']].map(([t, n, c]) =>
      `<button style="--cor:${c}" data-acao="novo" data-tipo="${t}">${n}</button>`).join('')}</div><div class="acoes"><button class="botao claro" data-acao="fechar">Fechar</button></div>`;
    $('#janela').showModal();
  },
  novo: b => novo(b.dataset.tipo, b.dataset.dia || (E.aba === 'calendario' ? E.dia : ''), b.dataset.id),
  editar: b => { const o = D.ler(b.dataset.id) || fin.obter(b.dataset.tipo, b.dataset.id); if (o) abrirForm(b.dataset.tipo, o); },
  fechar: () => $('#janela').close(),
  ajustes: abrirAjustes,
  feita: async b => { const t = D.ler(b.dataset.id); await D.salvar('tarefa', { feita: !t.feita, feitaEm: t.feita ? '' : new Date().toISOString() }, t.id); desenhar(); },
  prioridade: async b => {
    const t = D.ler(b.dataset.id), d = hoje(), tem = t.prioridadeEm === d;
    if (!tem && lista('tarefa').filter(x => x.prioridadeEm === d).length >= 3) return avisar('Você já escolheu três prioridades para hoje.');
    await D.salvar('tarefa', { prioridadeEm: tem ? '' : d }, t.id); desenhar();
  },
  check: async b => { const { id, dia } = b.dataset; await D.salvar('check', { habitoId: id, data: dia, feito: !cumpriu(id, dia) }, ID_CHECK(id, dia)); desenhar(); },
  humor: async b => { await guardarDiario(); const d = hoje(), v = b.dataset.id; await D.salvar('dia', { data: d, humor: D.ler(ID_DIA(d))?.humor === v ? '' : v }, ID_DIA(d)); desenhar(); },
  passo: async b => { const m = D.ler(b.dataset.id); await D.salvar('meta', { atual: Math.max(0, Math.round(((Number(m.atual) || 0) + Number(b.dataset.n)) * 100) / 100) }, m.id); desenhar(); },
  excluir: async b => {
    const t = b.closest('form').dataset.tipo, r = await fin.excluir(t, b.dataset.id, avisar) || await fit.excluir(t, b.dataset.id) || await cont.excluir(t, b.dataset.id) || await evo.excluir(t, b.dataset.id);
    if (r === 'recusado' || (!r && !confirm('Excluir este item?'))) return;
    if (!r) await D.excluir(b.dataset.id);
    $('#janela').close(); desenhar(); avisar('Item excluído.'); },
  exportar: async () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await D.exportar())], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `minha-central-${hoje()}.json` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    localStorage.setItem('central-backup', new Date().toISOString());
    avisar('Backup gerado.'); if (!$('#janela').open) desenhar();
  },
  importar: () => $('#arquivo').click()
};

const seguro = f => async (...a) => { try { await f(...a); } catch (e) { console.error(e); avisar(e.message || 'Não foi possível salvar.'); } };

document.addEventListener('click', seguro(async e => {
  const b = e.target.closest('[data-acao]');
  if (!b) return;
  if (b.closest('#tela') && b.dataset.acao !== 'aba') await guardarDiario();
  await ACOES[b.dataset.acao](b);
}));

document.addEventListener('submit', seguro(async e => {
  e.preventDefault();
  const f = e.target, v = Object.fromEntries(new FormData(f)), tipo = f.dataset.form;
  if (tipo === 'conta') return sync.enviarForm(f, v);
  if (tipo === 'pin') return pin.enviarForm(f, v);
  for (const k of ['titulo', 'nome']) if (k in v) v[k] = v[k].trim();
  let aviso = '';
  if (tipo !== 'ajustes' && (v.titulo === '' || v.nome === '')) return avisar('Escreva um nome.');
  if (tipo === 'prioridade') {
    await guardarDiario();
    await D.salvar('tarefa', { titulo: v.titulo, area: 'geral', data: hoje(), prioridadeEm: hoje(), feita: false });
    desenhar(); $('[data-form=prioridade] input')?.focus(); return;
  }
  const rapido = { compra: () => fit.novaCompra(v.nome), ideia: () => cont.novaIdeia(v.titulo) }[tipo];
  if (rapido) { await rapido(); desenhar(); $(`[data-form=${tipo}] input`)?.focus(); if (tipo === 'ideia') avisar('Ideia guardada.'); return; }
  if (tipo === 'ajustes') {
    const ver = new FormData(f).getAll('areas');
    await D.salvar('config', { nome: v.nome, ocultas: Object.keys(AREAS).filter(k => k !== 'geral' && !ver.includes(k)) }, ID_CONFIG);
    if (E.filtro && !visivel(E.filtro)) E.filtro = '';
  } else {
    let id = f.dataset.id || undefined, dados = v;
    const t = f.dataset.tipo;
    if (PREPARAR[t]) {
      const r = await PREPARAR[t](v, id, f);
      if (r.erro) return avisar(r.erro);
      ({ dados, id, aviso } = r);
    }
    if (t === 'evento') {
      if (v.fim && !v.inicio) return avisar('Informe também quando começa.');
      if (v.fim && v.fim <= v.inicio) return avisar('O término precisa ser depois do início.');
      if (!v.repete) v.ate = '';
      if (v.ate && v.ate < v.data) return avisar('A repetição termina antes de começar.');
    }
    if (t === 'habito') {
      v.dias = new FormData(f).getAll('dias').map(Number); v.pausado = !!v.pausado;
      if (!v.dias.length) return avisar('Escolha pelo menos um dia.');
      if (!id) v.desde = hoje();
    }
    if (t === 'meta') {
      v.periodo = f.periodo.value; v.ref = refDe(v.periodo, v.dataRef); delete v.dataRef;
      if (v.periodo === 'ano') v.paiId = '';
      if (v.periodo === 'semana' && v.modo === 'submetas') return avisar('Escolha outra forma de medir a meta da semana.');
      if (v.modo === 'habito' && !v.habitoId) return avisar('Crie um hábito antes de usar esta medida.');
      if (v.alvo) v.alvo = Number(v.alvo);
      v.atual = Number(v.atual) || 0;
    }
    await D.salvar(t, dados, id);
  }
  $('#janela').close(); desenhar(); avisar(aviso || 'Salvo.');
  navigator.storage?.persist?.();
}));

document.addEventListener('change', seguro(async e => {
  if (e.target.dataset.mudar) { E[e.target.dataset.mudar] = e.target.value; desenhar(); return; }
  if (e.target.form) AJUSTAR[e.target.form.dataset.tipo]?.(e.target.form, e.target);
  if (e.target.id === 'arquivo' && e.target.files[0]) {
    let obj; try { obj = JSON.parse(await e.target.files[0].text()); } catch { throw new Error('Não consegui ler este arquivo.'); } finally { e.target.value = ''; }
    const n = await D.importar(obj);
    $('#janela').close(); desenhar(); avisar(`${plural(n, 'registro restaurado', 'registros restaurados')}.`);
  }
}));

/* O diário salva sozinho, sem redesenhar a tela enquanto a pessoa escreve. */
let esperaDiario;
async function guardarDiario() {
  clearTimeout(esperaDiario);
  const t = $('#diario'); if (!t) return;
  const d = t.dataset.dia;
  if (t.value !== (D.ler(ID_DIA(d))?.texto || '')) await D.salvar('dia', { data: d, texto: t.value }, ID_DIA(d));
}
document.addEventListener('input', e => { if (e.target.id === 'diario') { clearTimeout(esperaDiario); esperaDiario = setTimeout(seguro(guardarDiario), 600); } });

const ocupado = () => $('#janela').open || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
document.addEventListener('visibilitychange', seguro(async () => {
  await guardarDiario();
  if (!document.hidden && diaDesenhado !== hoje() && !$('#janela').open) { E.dia = E.diaFit = hoje(); E.mes = E.dia.slice(0, 7); desenhar(); }
}));

/* ---------- início ---------- */
try {
  await D.abrir();
  await pin.inicio();
  iniciado = true;
  D.aoMudarFora(() => { if (!ocupado()) desenhar(); });
  desenhar();
  sync.iniciar();
} catch (e) {
  console.error(e);
  $('#tela').innerHTML = '<h1>Não foi possível abrir seus dados</h1><p style="margin-top:16px">Saia da navegação anônima, se for o caso, e recarregue a página.</p>';
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
