// Evolução: revisão da semana, fechamento do mês e retrospectiva do ano.
// Os números são sempre calculados na hora; só o que a pessoa escreve é guardado.
// O Devocional aparece como lembrança: sem comparação, meta cobrada ou alerta.
import { reduzir } from './fitness.js';
import { somaMes, real } from './financas.js';

const ABAS = { panorama: 'Panorama', semana: 'Semana', mes: 'Mês', ano: 'Ano' };
const TIPOS = { momento: 'Momento', conquista: 'Conquista', aprendizado: 'Aprendizado', gratidao: 'Gratidão' };
const REVISAO = { funcionou: 'O que funcionou bem', melhorar: 'O que foi difícil ou quero mudar', gratidao: 'Pelo que sou grata(o)', foco: 'Foco da próxima semana' };
const FECHAMENTO = { orgulho: 'Do que tenho orgulho', aprendi: 'O que aprendi', deixo: 'O que deixo para trás', levo: 'O que levo para o próximo mês' };
const PRIMEIRO_ANO = 2027;

export function criar({ D, esc, iso, hoje, somar, data, segunda, fmt, plural, cartao, vazio, botaoNovo, ico, campo, texto, opcoes, E, HUMOR, lista, visivel, progresso, nomePeriodo, linhaMeta, fin, dev }) {
  const ID_REV = s => D.idFixo(`revisao:${s}`), ID_FEC = m => D.idFixo(`fechamento:${m}`), ID_ANO = a => D.idFixo(`ano:${a}`);
  E.evo ||= 'panorama'; E.semEvo ||= ''; E.mesEvo ||= ''; E.anoEvo ||= ''; E.todasMem = false;
  const sem = () => E.semEvo || segunda(hoje()), mes = () => E.mesEvo || hoje().slice(0, 7);
  const ano = () => E.anoEvo || String(Math.max(PRIMEIRO_ANO, Number(hoje().slice(0, 4))));
  const nomeMes = (m, o = { month: 'long', year: 'numeric' }) => fmt(`${m}-01`, o);
  const fimMes = m => somar(`${somaMes(m, 1)}-01`, -1);
  const dcurta = d => fmt(d, { day: 'numeric', month: 'short' }), longa = d => fmt(d, { day: 'numeric', month: 'long', year: 'numeric' });
  const trecho = (t, n = 160) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n).trim()}…` : s; };

  /* ---------- números ---------- */
  function numeros(de, ate) {
    const f = ate < hoje() ? ate : hoje(), entre = d => !!d && d >= de && d <= f;
    const marcas = new Set(D.listar('check').filter(c => c.feito && entre(c.data)).map(c => `${c.habitoId}|${c.data}`));
    const habitos = lista('habito').filter(h => h.area !== 'devocional').map(h => {
      let feitos = 0, previstos = 0;
      for (let d = de; d <= f; d = somar(d, 1)) {
        const sim = marcas.has(`${h.id}|${d}`);
        if (sim) feitos++;
        if (sim || (!h.pausado && h.desde <= d && h.dias.includes(data(d).getDay()))) previstos++;
      }
      return { h, feitos, previstos };
    });
    const treinos = visivel('fitness') ? D.listar('treino').filter(t => entre(t.data)) : [];
    const humor = {}; D.listar('dia').filter(x => x.humor && entre(x.data)).forEach(x => { humor[x.humor] = (humor[x.humor] || 0) + 1; });
    return {
      tarefas: lista('tarefa').filter(t => t.feita && t.feitaEm && entre(iso(new Date(t.feitaEm)))).length,
      habitos, feitos: habitos.reduce((s, x) => s + x.feitos, 0), previstos: habitos.reduce((s, x) => s + x.previstos, 0),
      treinos: treinos.length, minutos: treinos.reduce((s, t) => s + (t.minutos || 0), 0),
      publicados: visivel('conteudo') ? D.listar('conteudo').filter(c => c.status === 'publicado' && entre(c.data)).length : 0,
      capitulos: visivel('devocional') ? D.listar('leitura').filter(x => entre(x.data)).length : 0,
      encontros: visivel('devocional') ? [...dev.datas()].filter(entre).length : 0, humor
    };
  }
  const bloco = (rot, v, nota = '') => `<div><dt>${rot}</dt><dd>${v}</dd>${nota ? `<small class="vazio">${nota}</small>` : ''}</div>`;
  function comparar(a, b, quando, dinheiro) {
    if (!quando) return '';
    const d = a - b;
    return d ? `${dinheiro ? real(Math.abs(d)) : Math.abs(d)} a ${d > 0 ? 'mais' : 'menos'} que em ${quando}` : `igual a ${quando}`;
  }
  function resumo(n, ant, quando) {
    return bloco('Tarefas feitas', n.tarefas, ant && comparar(n.tarefas, ant.tarefas, quando))
      + bloco('Hábitos cumpridos', n.feitos, n.previstos ? `de ${n.previstos} previstos` : '')
      + (visivel('fitness') ? bloco('Treinos', n.treinos, ant ? comparar(n.treinos, ant.treinos, quando) : n.minutos ? `${Math.round(n.minutos)} minutos` : '') : '')
      + (visivel('conteudo') ? bloco('Conteúdos publicados', n.publicados, ant && comparar(n.publicados, ant.publicados, quando)) : '')
      + (visivel('devocional') ? bloco('Capítulos lidos', n.capitulos) + bloco('Dias de encontro', n.encontros) : '');
  }
  function blocoHumor(n, titulo) {
    const l = HUMOR.filter(h => n.humor[h]).sort((a, b) => n.humor[b] - n.humor[a]), max = Math.max(1, ...l.map(h => n.humor[h]));
    return cartao(titulo, l.length ? l.map(h => `<div class="meta"><div class="linha"><span class="item">${esc(h)}</span><span>${plural(n.humor[h], 'dia', 'dias')}</span></div><div class="barra"><i style="width:${n.humor[h] / max * 100}%;background:#7ba7c0"></i></div></div>`).join('') : vazio('Conte como você está na tela Hoje e o retrato aparece aqui.'));
  }
  const alcancadas = f => lista('meta').filter(m => f(m) && progresso(m).p >= 1);
  const escritos = (o, campos) => Object.entries(campos).filter(([k]) => o?.[k]).map(([k, n]) => `<h3>${n}</h3><p class="linhas">${esc(o[k])}</p>`).join('');
  const navegar = (acao, titulo, fim, anterior, proximo) => `<div class="mesfin"><button class="redondo" data-acao="${acao}" data-n="-1" aria-label="${anterior}">${ico('antes')}</button><h2>${titulo}</h2><button class="redondo" data-acao="${acao}" data-n="1" aria-label="${proximo}" ${fim ? 'disabled' : ''}>${ico('depois')}</button></div>`;

  /* ---------- semana ---------- */
  const abertas = s => lista('tarefa').filter(t => !t.feita && t.data >= s && t.data <= somar(s, 6));
  function telaSemana() {
    const s = sem(), f = somar(s, 6), n = numeros(s, f), r = D.ler(ID_REV(s)), ab = abertas(s), ms = lista('meta').filter(m => m.periodo === 'semana' && m.ref === s);
    const antes = D.listar('revisao').filter(x => x.data !== s).sort((a, b) => b.data.localeCompare(a.data));
    return navegar('evoSem', `${dcurta(s)} a ${dcurta(f)}`, s >= segunda(hoje()), 'Semana anterior', 'Próxima semana') + `<div class="grade">
      ${cartao('Minha revisão', r ? escritos(r, REVISAO) : `<p>Dez minutos para olhar a semana com carinho e escolher o próximo passo.</p><p style="margin-top:14px"><button class="botao" data-acao="revisar">Fazer a revisão</button></p>`, { classe: 'destaque', acao: r ? '<button class="link" data-acao="revisar">Editar</button>' : '' })}
      ${cartao('A semana em números', `<dl class="trio">${resumo(n)}</dl>`)}
      ${cartao('Metas da semana', `${ms.length ? ms.map(m => linhaMeta(m)).join('') : vazio('Nenhuma meta para esta semana.')}<p style="margin-top:14px"><button class="link" data-acao="metaSemana" data-dia="${somar(s, 7)}">Criar meta para a semana seguinte</button></p>`)}
      ${cartao('O que ficou aberto', ab.length ? `<ul class="lista">${ab.map(t => `<li><button class="item" data-acao="editar" data-tipo="tarefa" data-id="${t.id}"><span>${esc(t.titulo)}</span><small>${dcurta(t.data)}</small></button></li>`).join('')}</ul><p style="margin-top:12px"><button class="botao claro" data-acao="levarTarefas" data-dia="${s}">Levar para ${destino(s) === hoje() ? 'hoje' : dcurta(destino(s))}</button></p>` : vazio('Nenhuma tarefa com prazo nesta semana ficou aberta.'))}
      ${antes.length ? cartao('Outras revisões', `<ul class="lista rolavel">${antes.map(x => `<li><button class="item" data-acao="irSemana" data-id="${x.data}"><span>${dcurta(x.data)} a ${longa(somar(x.data, 6))}</span><small>${esc(trecho(x.foco || x.funcionou || x.gratidao || x.melhorar, 90))}</small></button></li>`).join('')}</ul>`, { classe: 'larga' }) : ''}</div>`;
  }
  const destino = s => { const p = somar(s, 7); return p > hoje() ? p : hoje(); };

  /* ---------- mês ---------- */
  function atencao(m, n, fechado) {
    const l = [];
    if (visivel('financas')) {
      const r = fin.resumoMes(m), at = fin.contas(m).filter(c => !c.pago && c.vence < hoje()).length;
      if (r.limite && r.despesas > r.limite) l.push(`Os gastos passaram ${real(r.despesas - r.limite)} do orçamento.`);
      if (at) l.push(`${plural(at, 'conta venceu e não foi marcada', 'contas venceram e não foram marcadas')} como paga${at > 1 ? 's' : ''}.`);
    }
    const ts = lista('tarefa').filter(t => !t.feita && t.area !== 'devocional' && t.data?.slice(0, 7) === m && t.data < hoje()).length;
    if (ts) l.push(`${plural(ts, 'tarefa passou', 'tarefas passaram')} do prazo.`);
    n.habitos.filter(x => !x.h.pausado && x.previstos >= 4 && x.feitos / x.previstos < .5).sort((a, b) => a.feitos / a.previstos - b.feitos / b.previstos).slice(0, 3)
      .forEach(x => l.push(`${esc(x.h.nome)}: ${x.feitos} de ${plural(x.previstos, 'dia previsto', 'dias previstos')}. Talvez caiba uma versão menor.`));
    const ms = fechado ? lista('meta').filter(x => x.area !== 'devocional' && x.periodo === 'mes' && x.ref === m && progresso(x).p < 1).length : 0;
    if (ms) l.push(`${plural(ms, 'meta do mês continua', 'metas do mês continuam')} em aberto.`);
    return l;
  }
  function conquistasMes(m, n) {
    const r = visivel('financas') ? fin.resumoMes(m) : null;
    return [...alcancadas(x => x.periodo !== 'ano' && x.ref.slice(0, 7) === m).map(x => `Meta alcançada: ${esc(x.titulo)}`),
      ...D.listar('memoria').filter(x => x.tipoMem === 'conquista' && x.data.slice(0, 7) === m).map(x => esc(x.titulo)),
      ...n.habitos.filter(x => x.previstos >= 4 && x.feitos / x.previstos >= .8).map(x => `${esc(x.h.nome)}: ${x.feitos} de ${plural(x.previstos, 'dia', 'dias')}`),
      ...(r?.guardado > 0 ? [`${real(r.guardado)} guardados`] : [])];
  }
  function graficoSemanas(m) {
    const fim = fimMes(m), ini = `${m}-01`, l = [];
    for (let s = segunda(ini); s <= fim; s = somar(s, 7)) { const de = s < ini ? ini : s, ate = somar(s, 6) > fim ? fim : somar(s, 6); l.push([de, numeros(de, ate).feitos]); }
    const max = Math.max(1, ...l.map(x => x[1]));
    return l.some(x => x[1]) ? `<div class="colunas" role="img" aria-label="${l.map(([d, q]) => `a partir de ${dcurta(d)}, ${q}`).join('; ')}">${l.map(([d, q]) => `<div>${q}<i class="v" style="height:${q / max * 75}%"></i>${fmt(d, { day: '2-digit', month: '2-digit' })}</div>`).join('')}</div>` : vazio('Nenhum hábito marcado neste mês.');
  }
  const pontos = l => `<ul class="pontosl">${l.map(x => `<li>${x}</li>`).join('')}</ul>`;
  function telaMes() {
    const m = mes(), atual = hoje().slice(0, 7), fechado = m < atual, a = somaMes(m, -1), n = numeros(`${m}-01`, fimMes(m)), ant = fechado ? numeros(`${a}-01`, fimMes(a)) : null;
    const quando = nomeMes(a, { month: 'long' }), r = D.ler(ID_FEC(m)), c = conquistasMes(m, n), at = atencao(m, n, fechado), ms = lista('meta').filter(x => x.periodo === 'mes' && x.ref === m);
    const d = visivel('financas') ? fin.resumoMes(m) : null, da = d && fin.resumoMes(a), sobra = d && d.receitas - d.despesas - d.guardado;
    return navegar('evoMes', nomeMes(m), m >= atual, 'Mês anterior', 'Próximo mês') + `<div class="grade">
      ${cartao(r?.palavra ? esc(r.palavra) : 'Fechamento do mês', r ? escritos(r, FECHAMENTO) : `<p>${fechado ? 'Escreva como foi este mês antes de seguir.' : 'O mês ainda está acontecendo. Você pode escrever agora e completar depois.'}</p><p style="margin-top:14px"><button class="botao" data-acao="fecharMes">Escrever o fechamento</button></p>`, { classe: 'destaque', acao: r ? '<button class="link" data-acao="fecharMes">Editar</button>' : '' })}
      ${cartao(fechado ? 'O mês em números' : 'O mês até agora', `<dl class="trio">${resumo(n, ant, quando)}</dl>`)}
      ${cartao('Conquistas', c.length ? pontos(c) : vazio('Registre uma conquista, mesmo pequena.'), { acao: botaoNovo('memoria', 'Adicionar', 'data-id="conquista"') })}
      ${cartao('Pontos de atenção', at.length ? `${pontos(at)}<p class="vazio" style="margin-top:12px">São pistas para ajustar o caminho, não uma nota.</p>` : vazio('Nada pedindo atenção.'))}
      ${cartao('Hábitos por semana', graficoSemanas(m))}
      ${d ? cartao('Dinheiro', `<dl class="trio">${bloco('Entrou', real(d.receitas))}${bloco('Saiu', real(d.despesas), fechado && da.despesas ? comparar(d.despesas, da.despesas, quando, true) : '')}${bloco('Guardei', real(d.guardado))}${bloco('Sobra', real(sobra))}</dl>${fechado ? '' : '<p class="vazio" style="margin-top:12px">Inclui o que já está previsto até o fim do mês.</p>'}`) : ''}
      ${blocoHumor(n, 'Como me senti')}
      ${cartao('Metas do mês', ms.length ? ms.map(x => linhaMeta(x)).join('') : vazio('Nenhuma meta neste mês.'))}</div>`;
  }

  /* ---------- ano ---------- */
  const itemMem = x => `<li><button class="item" data-acao="editar" data-tipo="memoria" data-id="${x.id}"><span>${esc(x.titulo)}</span><small>${esc([dcurta(x.data), trecho(x.texto)].filter(Boolean).join(' · '))}</small></button></li>`;
  const itemTexto = (t, de, acao, id) => `<li><button class="item" data-acao="${acao}" data-id="${id}"><span>${esc(trecho(t))}</span><small>${de}</small></button></li>`;
  function telaAno() {
    const a = ano(), n = numeros(`${a}-01-01`, `${a}-12-31`), y = D.ler(ID_ANO(a)), doAno = d => String(d || '').slice(0, 4) === a;
    const mems = D.listar('memoria').filter(x => doAno(x.data)).sort((p, q) => q.data.localeCompare(p.data) || (q.criado || '').localeCompare(p.criado || '')), de = t => mems.filter(x => x.tipoMem === t);
    const meses = Array.from({ length: 12 }, (_, i) => `${a}-${String(i + 1).padStart(2, '0')}`), fec = meses.map(m => D.ler(ID_FEC(m))).filter(Boolean).reverse();
    const revs = D.listar('revisao').filter(x => doAno(x.data)).sort((p, q) => q.data.localeCompare(p.data)), metas = alcancadas(m => doAno(m.ref)).sort((p, q) => p.ref.length - q.ref.length || q.ref.localeCompare(p.ref));
    const dosMeses = k => fec.filter(x => x[k]).map(x => itemTexto(x[k], `Fechamento de ${nomeMes(x.mes, { month: 'long' })}`, 'irMes', x.mes));
    const mural = mems.filter(x => x.temFoto || x.tipoMem === 'momento'), ver = E.todasMem ? mural : mural.slice(0, 12);
    const passados = meses.filter(m => m <= hoje().slice(0, 7)), guardado = visivel('financas') ? passados.reduce((s, m) => s + fin.resumoMes(m).guardado, 0) : 0;
    const quadro = (t, l, v, tipo) => cartao(t, l.length ? `<ul class="lista rolavel">${l.join('')}</ul>` : vazio(v), { acao: botaoNovo('memoria', 'Adicionar', `data-id="${tipo}"`) });
    const caps = D.listar('capsula').filter(c => doAno(c.abre) || doAno(c.escrita)).sort((p, q) => p.abre.localeCompare(q.abre));
    return navegar('evoAno', 'Retrospectiva', Number(a) >= Math.max(PRIMEIRO_ANO, Number(hoje().slice(0, 4))), 'Ano anterior', 'Próximo ano') + `<div class="grade">
      <section class="cartao destaque larga abertura"><p>Minha palavra para ${a}</p><p class="palavra">${y?.palavra ? esc(y.palavra) : 'Ainda por escolher'}</p>${y?.intencao ? `<p class="linhas">${esc(y.intencao)}</p>` : ''}${y?.carta ? `<details><summary>Carta para fechar o ano</summary><p class="linhas">${esc(y.carta)}</p></details>` : ''}
        <div class="pilulas"><button class="botao" data-acao="escreverAno">${y ? 'Editar' : 'Escolher minha palavra'}</button></div></section>
      ${cartao('Mês a mês', `<div class="meses">${meses.map(m => { const f = D.ler(ID_FEC(m)), q = mems.filter(x => x.data.slice(0, 7) === m).length; return `<button data-acao="irMes" data-id="${m}" ${m > hoje().slice(0, 7) ? 'disabled' : ''} class="${f ? 'ok' : ''}"><b>${nomeMes(m, { month: 'long' })}</b><small>${f?.palavra ? esc(f.palavra) : q ? plural(q, 'memória', 'memórias') : f ? 'Fechado' : ''}</small></button>`; }).join('')}</div>`, { classe: 'larga' })}
      ${cartao('Memórias', mural.length ? `<div class="mural">${ver.map(x => `<div><button class="foto" data-acao="editar" data-tipo="memoria" data-id="${x.id}">${x.temFoto ? `<img data-foto="${x.id}" alt="${esc(x.titulo)}">` : ''}<b>${esc(x.titulo)}</b><small>${dcurta(x.data)}</small>${x.texto ? `<small>${esc(trecho(x.texto, 120))}</small>` : ''}</button></div>`).join('')}</div>${mural.length > 12 ? `<button class="link" data-acao="todasMem">${E.todasMem ? 'Mostrar menos' : `Ver todas (${mural.length})`}</button>` : ''}` : vazio('Guarde os dias que você vai querer lembrar, com ou sem foto.'), { classe: 'larga', acao: botaoNovo('memoria', 'Adicionar', 'data-id="momento"') })}
      ${quadro('Conquistas', [...de('conquista').map(itemMem), ...metas.map(m => `<li><button class="item" data-acao="editar" data-tipo="meta" data-id="${m.id}"><span>${esc(m.titulo)}</span><small>Meta alcançada · ${esc(nomePeriodo(m))}</small></button></li>`), ...dosMeses('orgulho')], 'As metas alcançadas aparecem aqui sozinhas.', 'conquista')}
      ${quadro('Aprendizados', [...de('aprendizado').map(itemMem), ...dosMeses('aprendi')], 'O que o ano está ensinando a você?', 'aprendizado')}
      ${quadro('Gratidão', [...de('gratidao').map(itemMem), ...revs.filter(x => x.gratidao).map(x => itemTexto(x.gratidao, `Semana de ${dcurta(x.data)}`, 'irSemana', x.data))], 'O que você escrever nas revisões da semana aparece aqui.', 'gratidao')}
      ${cartao('O ano em números', `<dl class="trio">${resumo(n)}${visivel('financas') ? bloco('Guardei', real(guardado)) : ''}${bloco('Metas alcançadas', metas.length)}</dl>`)}
      ${cartao('Cápsula do tempo', caps.length ? `<ul class="lista">${caps.map(c => `<li>${c.abre <= hoje() ? `<details class="item"><summary>${esc(c.titulo)}</summary><p class="linhas">${esc(c.texto)}</p><small>Escrita em ${longa(c.escrita)}</small></details>` : `<span class="item">${esc(c.titulo)}<small>Fechada até ${longa(c.abre)}</small></span>`}<button class="link" data-acao="apagarCapsula" data-id="${c.id}" aria-label="Excluir ${esc(c.titulo)}" style="margin:0">Excluir</button></li>`).join('')}</ul>` : vazio('Escreva para você no futuro. A mensagem só aparece na data escolhida.'), { acao: botaoNovo('capsula', 'Escrever') })}
      ${blocoHumor(n, 'Como me senti no ano')}</div>`;
  }

  const tela = panorama => `<div class="topo"><h1>${E.evo === 'ano' ? `Meu ${ano()}` : 'Evolução'}</h1></div><div class="pilulas filtros" role="group" aria-label="Período">${Object.entries(ABAS).map(([k, n]) => `<button class="pilula" data-acao="evoAba" data-id="${k}" aria-pressed="${E.evo === k}">${k === 'ano' ? `Meu ${ano()}` : n}</button>`).join('')}</div>${{ panorama, semana: telaSemana, mes: telaMes, ano: telaAno }[E.evo]()}`;

  /* ---------- cartões da tela Hoje ---------- */
  function cartoesHoje() {
    const h = hoje(), dia = data(h).getDay(), s = segunda(h), r = [], usa = D.total() > 5;
    const foco = D.ler(ID_REV(somar(s, -7)))?.foco;
    if (foco) r.push(cartao('Foco da semana', `<p class="linhas">${esc(foco)}</p>`));
    D.listar('capsula').filter(c => c.abre <= h && !c.lida).forEach(c => r.push(cartao('Uma cápsula do tempo abriu', `<p>${esc(c.titulo)}, escrita em ${longa(c.escrita)}.</p><p style="margin-top:14px"><button class="botao" data-acao="lerCapsula" data-id="${c.id}">Ler a mensagem</button></p>`, { classe: 'ceu' })));
    const alvo = dia === 0 || dia === 6 ? s : dia === 1 ? somar(s, -7) : '';
    if (usa && alvo && !D.ler(ID_REV(alvo))) r.push(cartao('Revisão da semana', `<p>Que tal olhar para a semana e escolher o próximo passo?</p><p style="margin-top:14px"><button class="botao claro" data-acao="irSemana" data-id="${alvo}">Abrir a revisão</button></p>`));
    const m = h.slice(0, 7), d = Number(h.slice(8)), mAlvo = somar(h, 1).slice(0, 7) !== m ? m : d <= 5 ? somaMes(m, -1) : '';
    if (usa && mAlvo && !D.ler(ID_FEC(mAlvo))) r.push(cartao(`Fechamento de ${nomeMes(mAlvo, { month: 'long' })}`, `<p>Veja o que o mês trouxe e escreva o que quer levar adiante.</p><p style="margin-top:14px"><button class="botao claro" data-acao="irMes" data-id="${mAlvo}">Abrir o fechamento</button></p>`));
    return r.join('');
  }

  /* ---------- formulários ---------- */
  const area = (n, v, linhas, x = '') => `<textarea name="${n}" maxlength="20000" rows="${linhas}" ${x}>${esc(v)}</textarea>`;
  const oculto = (n, v) => `<input type="hidden" name="${n}" value="${esc(v)}">`;
  const FORM = {
    revisao: ['revisão da semana', 'Escrever', r => oculto('data', r.data) + '<p class="vazio">Responda só o que fizer sentido.</p>' + Object.entries(REVISAO).map(([k, n]) => campo(n, area(k, r[k], 3))).join('')],
    fechamento: ['fechamento do mês', 'Escrever', r => oculto('mes', r.mes) + campo(`${nomeMes(r.mes, { month: 'long' }).replace(/^./, c => c.toUpperCase())} em uma palavra`, texto('palavra', r.palavra, 'maxlength="30"')) + Object.entries(FECHAMENTO).map(([k, n]) => campo(n, area(k, r[k], 3))).join('')],
    ano: ['meu ano', 'Escrever', r => oculto('ano', r.ano) + campo(`Minha palavra para ${r.ano}`, texto('palavra', r.palavra, 'maxlength="30"')) + campo('O que quero viver', area('intencao', r.intencao, 4)) + campo('Carta para fechar o ano', area('carta', r.carta, 5, 'placeholder="Deixe para dezembro, se preferir."'))],
    memoria: ['memória', 'Nova', r => (r.id && r.temFoto ? `<img class="fotogrande" data-foto="${r.id}" alt="">` : '') + campo('Título', texto('titulo', r.titulo, 'required maxlength="120"')) + `<div class="dupla">${campo('Data', texto('data', r.data, 'type="date" required'))}${campo('Tipo', `<select name="tipoMem">${opcoes(Object.entries(TIPOS), r.tipoMem)}</select>`)}</div>${campo('O que quero lembrar', area('texto', r.texto, 5))}` + (r.temFoto ? '' : campo('Foto (opcional)', '<input type="file" name="arquivo" accept="image/*">'))],
    capsula: ['cápsula do tempo', 'Nova', r => campo('Título', texto('titulo', r.titulo, 'required maxlength="120"')) + campo('Abrir em', texto('abre', r.abre, 'type="date" required')) + campo('Mensagem', area('texto', r.texto, 8, 'required')) + '<p class="vazio">Depois de guardar, não dá para editar nem ler antes da data. O texto continua legível dentro do arquivo de backup.</p>']
  };
  const padrao = (tipo, dia, id) => ({ memoria: { data: dia || hoje(), tipoMem: TIPOS[id] ? id : 'momento' }, capsula: { abre: hoje() < `${ano()}-12-31` ? `${ano()}-12-31` : somar(hoje(), 365) } }[tipo]);
  const algo = (v, ks) => ks.some(k => v[k]?.trim()), ERRO = { erro: 'Escreva pelo menos uma linha.' };
  const PREPARAR = {
    revisao: v => algo(v, Object.keys(REVISAO)) ? { dados: v, id: ID_REV(v.data) } : ERRO,
    fechamento: v => algo(v, ['palavra', ...Object.keys(FECHAMENTO)]) ? { dados: v, id: ID_FEC(v.mes) } : ERRO,
    ano: v => algo(v, ['palavra', 'intencao', 'carta']) ? { dados: v, id: ID_ANO(v.ano) } : ERRO,
    async memoria(v, id) {
      const { arquivo, ...dados } = v, alvo = id || crypto.randomUUID();
      if (!id) { dados.criado = new Date().toISOString(); dados.temFoto = false; }
      if (arquivo?.size) { await D.salvarFoto(alvo, await reduzir(arquivo)); dados.temFoto = true; }
      if (E.evo === 'ano') E.anoEvo = dados.data.slice(0, 4);
      return { dados, id: alvo };
    },
    capsula(v) {
      if (v.abre <= hoje()) return { erro: 'Escolha uma data depois de hoje.' };
      if (!v.texto.trim()) return { erro: 'Escreva a mensagem.' };
      return { dados: { ...v, escrita: hoje(), lida: false }, aviso: `Cápsula fechada até ${longa(v.abre)}.` };
    }
  };
  async function excluir(tipo, id) {
    if (tipo !== 'memoria') return '';
    if (!confirm('Excluir esta memória? Não dá para desfazer.')) return 'recusado';
    await D.excluir(id); await D.apagarFoto(id);
    return 'feito';
  }

  const ir = (evo, x) => { Object.assign(E, { aba: 'evolucao', evo, ...x }); scrollTo(0, 0); };
  const ACOES = {
    evoAba: b => { E.evo = b.dataset.id; },
    evoSem: b => { E.semEvo = somar(sem(), 7 * Number(b.dataset.n)); },
    evoMes: b => { E.mesEvo = somaMes(mes(), Number(b.dataset.n)); },
    evoAno: b => { E.anoEvo = String(Number(ano()) + Number(b.dataset.n)); E.todasMem = false; },
    irSemana: b => ir('semana', { semEvo: b.dataset.id }),
    irMes: b => ir('mes', { mesEvo: b.dataset.id }),
    todasMem: () => { E.todasMem = !E.todasMem; },
    lerCapsula: async b => { const c = D.ler(b.dataset.id); await D.salvar('capsula', { lida: true }, c.id); ir('ano', { anoEvo: c.abre.slice(0, 4) }); },
    apagarCapsula: async b => { if (confirm('Excluir esta cápsula? Não dá para desfazer.')) await D.excluir(b.dataset.id); },
    levarTarefas: async b => { const s = b.dataset.dia, l = abertas(s), d = destino(s); if (confirm(`Mudar o prazo de ${plural(l.length, 'tarefa', 'tarefas')} para ${longa(d)}?`)) for (const t of l) await D.salvar('tarefa', { data: d }, t.id); }
  };

  return {
    tela, cartoesHoje, FORM, PREPARAR, ACOES, padrao, excluir,
    formRevisao: () => D.ler(ID_REV(sem())) || { data: sem() },
    formFechamento: () => D.ler(ID_FEC(mes())) || { mes: mes() },
    formAno: () => D.ler(ID_ANO(ano())) || { ano: ano() }
  };
}
