// Fitness: treinos, água, alimentação, receitas, compras, medidas e fotos.

const lerNum = s => {
  let t = String(s ?? '').replace(/\s/g, '');
  if (!t) return 0;
  t = /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t.replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) && Number(t) < 1e6 ? Number(t) : NaN;
};
const num = n => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const paraCampo = n => n ? String(Math.round(n * 100) / 100).replace('.', ',') : '';

const MEDIDAS = { peso: ['Peso', 'kg'], cintura: ['Cintura', 'cm'], quadril: ['Quadril', 'cm'], peito: ['Peito', 'cm'], braco: ['Braço', 'cm'], coxa: ['Coxa', 'cm'], gordura: ['Gordura', '%'] };
const MOMENTOS = { cafe: 'Café da manhã', almoco: 'Almoço', lanche: 'Lanche', jantar: 'Jantar' };
const MODOS = { musculacao: 'Musculação', cardio: 'Cardio', outro: 'Outro' };
const ORDEM = Object.keys(MOMENTOS);

// "2 ovos" -> [2, "ovos"]; "1/2 xícara de aveia" -> [0.5, "xícara de aveia"]; "sal" -> [0, "sal"]
export function lerIngrediente(l) {
  const t = l.trim().replace(/^[-•*]\s*/, '').replace(/^(\d{1,3})\.(\d{3})(?!\d)/, '$1$2');
  let m = t.match(/^(\d+)\s*\/\s*([1-9]\d*)\s*(.+)$/);
  if (m) return [m[1] / m[2], m[3].trim()];
  m = t.match(/^(\d+(?:[.,]\d+)?)\s*(.+)$/);
  return m ? [Number(m[1].replace(',', '.')), m[2].trim()] : [0, t];
}

// Reduz a foto e, ao redesenhá-la, descarta localização e outros dados da câmera.
async function reduzir(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { throw new Error('Não consegui abrir esta imagem. Use uma foto JPG ou PNG.'); }
    const e = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * e); c.height = Math.round(img.naturalHeight * e);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .82));
    if (!b) throw new Error('Não consegui preparar esta imagem.');
    return b;
  } finally { URL.revokeObjectURL(url); }
}

export function criar({ D, esc, hoje, somar, data, segunda, fmt, plural, cartao, vazio, botaoNovo, ico, campo, texto, opcoes, E, fin, real }) {
  const ID_CFG = D.idFixo('fitness'), ID_AGUA = d => D.idFixo(`agua:${d}`), ID_TREINO = (p, d) => D.idFixo(`treino:${p}:${d}`);
  E.diaFit ||= hoje(); E.medida ||= 'peso'; E.verFotos = false; E.todasMedidas = false;
  const cfg = () => ({ aguaMeta: 2000, copo: 250, kcal: 0, proteina: 0, ...(D.ler(ID_CFG) || {}) });
  const dcurta = d => fmt(d, { day: 'numeric', month: 'short' });
  const aguaDo = d => D.ler(ID_AGUA(d))?.ml || 0;
  const litros = ml => `${(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L`;
  const planosDo = d => D.listar('treinoplano').filter(p => !p.pausado && p.desde <= d && p.dias.includes(data(d).getDay())).sort((a, b) => a.nome.localeCompare(b.nome));
  const treinosEm = (de, ate) => D.listar('treino').filter(t => t.data >= de && t.data <= ate);
  const refeicoes = (de, ate) => D.listar('refeicao').filter(r => r.data >= de && r.data <= ate).sort((a, b) => a.data.localeCompare(b.data) || ORDEM.indexOf(a.momento) - ORDEM.indexOf(b.momento));
  const barra = (p, cor = 'var(--verde)') => `<div class="barra"><i style="width:${Math.max(0, Math.min(100, p * 100))}%;background:${cor}"></i></div>`;
  const check = (acao, id, sim, rot, dia = '') => `<button class="check" data-acao="${acao}" data-id="${id}" ${dia ? `data-dia="${dia}"` : ''} aria-pressed="${sim}" aria-label="${esc(rot)}"><i>${ico('check')}</i></button>`;

  /* ---------- blocos ---------- */
  function treinosDoDia(d) {
    const planos = planosDo(d), usados = new Set(planos.map(p => ID_TREINO(p.id, d)));
    const linhas = planos.map(p => {
      const f = D.ler(ID_TREINO(p.id, d));
      return `<li class="${f ? 'feita' : ''}">${check('treinar', p.id, !!f, `Treino feito: ${p.nome}`, d)}<button class="item" data-acao="editar" data-tipo="${f ? 'treino' : 'treinoplano'}" data-id="${f ? f.id : p.id}"><b class="normal">${esc(f?.nome || p.nome)}</b>
        <small>${esc([MODOS[p.modo], (f?.minutos || p.minutos) && `${num(f?.minutos || p.minutos)} min`, f?.nota].filter(Boolean).join(' · '))}</small></button></li>
        ${p.exercicios && !f ? `<li class="soltos"><details><summary>Ver exercícios</summary><p class="linhas">${esc(p.exercicios)}</p></details></li>` : ''}`;
    });
    treinosEm(d, d).filter(t => !usados.has(t.id)).forEach(t => linhas.push(`<li class="feita"><span class="check" aria-hidden="true"><i class="cheio">✓</i></span><button class="item" data-acao="editar" data-tipo="treino" data-id="${t.id}"><b class="normal">${esc(t.nome)}</b><small>${esc([MODOS[t.modo], t.minutos && `${num(t.minutos)} min`, t.nota].filter(Boolean).join(' · '))}</small></button></li>`));
    return linhas.length ? `<ul class="lista">${linhas.join('')}</ul>` : '';
  }

  function blocoAgua(d) {
    const c = cfg(), ml = aguaDo(d);
    return `<p class="grande">${litros(ml)} <small>de ${litros(c.aguaMeta)}</small></p>${barra(ml / c.aguaMeta, '#2f6f93')}
      <div class="pilulas" style="margin-top:14px"><button class="pilula" data-acao="agua" data-dia="${d}" data-n="${c.copo}">+ ${num(c.copo)} ml</button><button class="pilula" data-acao="agua" data-dia="${d}" data-n="500">+ 500 ml</button>
      ${ml ? `<button class="pilula" data-acao="agua" data-dia="${d}" data-n="-${c.copo}" aria-label="Tirar ${num(c.copo)} ml">− ${num(c.copo)}</button>` : ''}</div>`;
  }

  function somaRef(d) { const r = refeicoes(d, d).filter(x => x.feita); return { kcal: r.reduce((s, x) => s + (x.kcal || 0), 0), prot: r.reduce((s, x) => s + (x.proteina || 0), 0) }; }
  const linhaRef = r => `<li class="${r.feita ? 'feita' : ''}">${check('comer', r.id, !!r.feita, `Refeição feita: ${r.titulo}`)}<button class="item" data-acao="editar" data-tipo="refeicao" data-id="${r.id}"><b class="normal">${esc(r.titulo)}</b>
    <small>${esc([MOMENTOS[r.momento], r.kcal && `${num(r.kcal)} kcal`, r.proteina && `${num(r.proteina)} g de proteína`].filter(Boolean).join(' · '))}</small></button></li>`;

  function blocoAlimentacao(d) {
    const c = cfg(), s = somaRef(d), l = refeicoes(d, d);
    const um = (n, v, m, u) => `<div><dt>${n}</dt><dd>${num(v)} ${u}</dd>${m ? `<small class="vazio">referência: ${num(m)} ${u}</small>${barra(v / m)}` : ''}</div>`;
    return cartao('Alimentação', `<dl class="trio" style="margin-bottom:12px">${um('Calorias', s.kcal, c.kcal, 'kcal')}${um('Proteína', s.prot, c.proteina, 'g')}</dl>
      ${l.length ? `<ul class="lista">${l.map(linhaRef).join('')}</ul>` : vazio('Nenhuma refeição neste dia.')}`, { acao: botaoNovo('refeicao', 'Adicionar', `data-dia="${d}"`) });
  }

  function blocoPlano() {
    const D7 = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], ps = D.listar('treinoplano').sort((a, b) => a.nome.localeCompare(b.nome));
    return cartao('Semana de treinos', ps.length ? `<ul class="lista">${ps.map(p => `<li><button class="item" data-acao="editar" data-tipo="treinoplano" data-id="${p.id}"><span>${esc(p.nome)}</span><small>${p.pausado ? 'Pausado' : `${MODOS[p.modo]} · ${p.dias.map(i => D7[i]).join(', ')}`}</small></button></li>`).join('')}</ul>` : vazio('Monte sua semana de musculação e cardio.'), { acao: botaoNovo('treinoplano') });
  }

  function blocoSemana() {
    const s = segunda(E.diaFit), l = refeicoes(s, somar(s, 6)), antes = refeicoes(somar(s, -7), somar(s, -1));
    const dias = Array.from({ length: 7 }, (_, i) => somar(s, i));
    return cartao('Refeições da semana', `${dias.map(d => { const r = l.filter(x => x.data === d); return `<div class="diaref"><h3>${fmt(d, { weekday: 'short', day: 'numeric' })}</h3><div>${r.map(x => `<button class="etiqueta ${x.feita ? 'ok' : ''}" data-acao="editar" data-tipo="refeicao" data-id="${x.id}"><small>${MOMENTOS[x.momento]}</small>${esc(x.titulo)}</button>`).join('')}
      <button class="etiqueta mais1" data-acao="novo" data-tipo="refeicao" data-dia="${d}" aria-label="Planejar refeição em ${fmt(d, { weekday: 'long' })}">+</button></div></div>`; }).join('')}
      <div class="pilulas" style="margin-top:14px">${!l.length && antes.length ? '<button class="pilula" data-acao="copiarSemana">Copiar semana anterior</button>' : ''}${l.some(x => x.receitaId && !x.feita) ? '<button class="pilula" data-acao="gerarCompras">Levar ingredientes para a lista</button>' : ''}</div>`, { classe: 'larga' });
  }

  function blocoReceitas() {
    const l = D.listar('receita').sort((a, b) => a.nome.localeCompare(b.nome));
    return cartao('Receitas', l.length ? `<ul class="lista rolavel">${l.map(r => `<li><button class="item" data-acao="editar" data-tipo="receita" data-id="${r.id}"><span>${esc(r.nome)}</span><small>${esc([plural(r.porcoes, 'porção', 'porções'), r.kcal && `${num(r.kcal)} kcal`, r.proteina && `${num(r.proteina)} g de proteína`].filter(Boolean).join(' · '))}</small></button></li>`).join('')}</ul>` : vazio('Guarde aqui as receitas que funcionam para você.'), { acao: botaoNovo('receita') });
  }

  const nomeCompra = c => c.qtd ? `${num(c.qtd)} ${c.nome}` : c.nome;
  function blocoCompras() {
    const l = D.listar('compra').sort((a, b) => !!a.feito - !!b.feito || a.nome.localeCompare(b.nome)), f = l.filter(c => c.feito).length;
    return cartao('Lista de compras', `<form class="rapido" data-form="compra" style="margin:0 0 8px"><input name="nome" maxlength="100" required aria-label="Novo item" placeholder="Ex.: 12 ovos"><button class="botao">Incluir</button></form>
      ${l.length ? `<ul class="lista rolavel">${l.map(c => `<li class="${c.feito ? 'feita' : ''}">${check('comprar', c.id, !!c.feito, `Comprado: ${c.nome}`)}<button class="item" data-acao="editar" data-tipo="compra" data-id="${c.id}"><span>${esc(nomeCompra(c))}</span></button></li>`).join('')}</ul>` : vazio('Lista vazia.')}
      ${f ? `<div class="pilulas" style="margin-top:12px"><button class="pilula" data-acao="gastoMercado">Lançar gasto</button><button class="pilula" data-acao="limparCompras">Limpar comprados (${f})</button></div>` : ''}`);
  }

  function blocoOrcamento() {
    const { gasto, limite } = fin.alimentacao(), r = limite - gasto;
    return cartao('Orçamento de alimentação', `<p class="grande">${real(limite ? Math.abs(r) : gasto)}</p>${limite ? barra(gasto / limite, r < 0 ? 'var(--vermelho)' : undefined) : ''}
      <p style="margin-top:8px">${limite ? `${r >= 0 ? 'ainda disponíveis' : 'acima do limite'}. Gasto no mês: ${real(gasto)} de ${real(limite)}.` : 'gastos neste mês, ainda sem limite.'}</p><p class="vazio">Soma Mercado e Restaurantes, da área Finanças.</p>`,
      { acao: `<button class="link" data-acao="orcamentoMes">${limite ? 'Ajustar' : 'Definir'}</button>` });
  }

  function blocoMedidas() {
    const todas = D.listar('medida').sort((a, b) => a.data.localeCompare(b.data)), k = E.medida, [n, u] = MEDIDAS[k];
    const pts = todas.filter(m => m[k]).map(m => ({ d: m.data, v: m[k] }));
    let g = vazio(`Registre ${n.toLowerCase()} para começar o gráfico.`);
    if (pts.length) {
      const a = pts[0], z = pts.at(-1), t0 = +data(a.d), dt = +data(z.d) - t0, vs = pts.map(p => p.v), min = Math.min(...vs), dv = Math.max(...vs) - min;
      const xy = pts.map(p => [dt ? 3 + (data(p.d) - t0) / dt * 94 : 50, dv ? 90 - (p.v - min) / dv * 80 : 50]);
      const dif = z.v - a.v;
      g = `<p class="grande">${num(z.v)} ${u}</p><p>${pts.length > 1 ? `${dif > 0 ? '+' : dif < 0 ? '−' : ''}${num(Math.abs(dif))} ${u} desde ${fmt(a.d, { day: 'numeric', month: 'long' })}` : `Primeiro registro em ${dcurta(a.d)}`}</p>
        <div class="graf" role="img" aria-label="${esc(`${n}: ${pts.slice(-12).map(p => `${dcurta(p.d)}, ${num(p.v)} ${u}`).join('; ')}`)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline vector-effect="non-scaling-stroke" points="${xy.map(p => p.map(v => v.toFixed(2)).join()).join(' ')}"/></svg>${xy.map(([x, y], i) => `<i style="left:${x}%;top:${y}%" title="${dcurta(pts[i].d)}: ${num(pts[i].v)} ${u}"></i>`).join('')}</div>
        <div class="eixo"><span>${dcurta(a.d)}</span>${dv ? `<span>de ${num(min)} a ${num(min + dv)} ${u}</span>` : ''}<span>${pts.length > 1 ? dcurta(z.d) : ''}</span></div>`;
    }
    const inv = [...todas].reverse(), ver = E.todasMedidas ? inv : inv.slice(0, 4);
    return cartao('Evolução do corpo', `<div class="pilulas" style="margin-bottom:14px">${Object.entries(MEDIDAS).map(([x, [r]]) => `<button class="pilula" data-acao="medida" data-id="${x}" aria-pressed="${x === k}">${r}</button>`).join('')}</div>${g}
      ${inv.length ? `<ul class="lista" style="margin-top:14px">${ver.map(m => `<li><button class="item" data-acao="editar" data-tipo="medida" data-id="${m.id}"><span>${fmt(m.data, { day: 'numeric', month: 'long', year: 'numeric' })}</span><small>${Object.entries(MEDIDAS).filter(([x]) => m[x]).map(([x, [r, y]]) => `${r} ${num(m[x])} ${y}`).join(' · ')}</small></button></li>`).join('')}</ul>${inv.length > 4 ? `<button class="link" data-acao="todasMedidas">${E.todasMedidas ? 'Mostrar menos' : `Ver todos (${inv.length})`}</button>` : ''}` : ''}`,
      { acao: botaoNovo('medida', 'Registrar'), classe: 'larga' });
  }

  function blocoConstancia() {
    const c = cfg(), s0 = segunda(hoje()), sem = Array.from({ length: 8 }, (_, i) => somar(s0, -7 * (7 - i))).map(s => [s, treinosEm(s, somar(s, 6)).length]);
    const max = Math.max(1, ...sem.map(x => x[1])), dias = Array.from({ length: 7 }, (_, i) => somar(s0, i));
    const prev = dias.reduce((n, d) => n + planosDo(d).length, 0), ag = dias.filter(d => aguaDo(d) >= c.aguaMeta).length;
    return cartao('Constância', `<p>${plural(sem[7][1], 'treino feito', 'treinos feitos')} nesta semana${prev ? `, com ${plural(prev, 'previsto', 'previstos')}` : ''}. Água completa em ${plural(ag, 'dia', 'dias')}.</p>
      <div class="colunas" style="margin-top:14px" role="img" aria-label="Treinos por semana: ${sem.map(([s, n]) => `${dcurta(s)}, ${n}`).join('; ')}">${sem.map(([s, n]) => `<div>${n}<i class="v" style="height:${n / max * 75}%"></i>${fmt(s, { day: '2-digit', month: '2-digit' })}</div>`).join('')}</div><p class="vazio" style="margin-top:8px">Treinos por semana</p>`);
  }

  function blocoFotos() {
    const l = D.listar('foto').sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id));
    const img = (f, r = '') => `<button class="foto" data-acao="editar" data-tipo="foto" data-id="${f.id}"><img data-foto="${f.id}" alt="Foto de ${fmt(f.data, { day: 'numeric', month: 'long', year: 'numeric' })}"><small>${r}${dcurta(f.data)}</small></button>`;
    const corpo = !l.length ? vazio('As fotos ficam só neste aparelho e no seu backup.')
      : !E.verFotos ? `<p style="margin-bottom:12px">${plural(l.length, 'foto guardada', 'fotos guardadas')}.</p><button class="botao claro" data-acao="verFotos">Mostrar fotos</button>`
        : `${l.length > 1 ? `<div class="fotos duas">${img(l[0], 'Início · ')}${img(l.at(-1), 'Mais recente · ')}</div>` : ''}<div class="fotos">${[...l].reverse().slice(l.length > 1 ? 1 : 0, l.length > 1 ? -1 : undefined).map(f => img(f)).join('')}</div><button class="link" data-acao="verFotos">Ocultar fotos</button>`;
    return cartao('Fotos de evolução', corpo, { acao: botaoNovo('foto') });
  }

  function tela() {
    const d = E.diaFit, nome = d === hoje() ? 'Hoje' : d === somar(hoje(), -1) ? 'Ontem' : fmt(d, { weekday: 'long', day: 'numeric', month: 'short' });
    return `<div class="mesfin"><button class="redondo" data-acao="diaFit" data-n="-1" aria-label="Dia anterior">${ico('antes')}</button><h2>${nome}</h2><button class="redondo" data-acao="diaFit" data-n="1" aria-label="Próximo dia">${ico('depois')}</button></div>
    <div class="grade" style="margin-bottom:16px">
    ${cartao('Treino', treinosDoDia(d) || vazio('Nenhum treino previsto. Descansar também conta.'), { acao: botaoNovo('treino', 'Registrar', `data-dia="${d}"`), classe: 'destaque' })}
    ${cartao('Água', blocoAgua(d), { acao: '<button class="link" data-acao="fitconfig">Ajustar</button>', classe: 'ceu' })}
    ${blocoAlimentacao(d)}${blocoPlano()}${blocoSemana()}${blocoReceitas()}${blocoCompras()}${blocoOrcamento()}${blocoConstancia()}${blocoMedidas()}${blocoFotos()}</div>`;
  }

  function cartaoHoje() {
    const usa = D.listar('treinoplano').length || D.listar('agua').length || D.listar('refeicao').length;
    if (!usa) return '';
    const s = somaRef(hoje());
    return cartao('Corpo e energia', `${treinosDoDia(hoje())}${blocoAgua(hoje())}${s.kcal || s.prot ? `<p style="margin-top:12px">${num(s.kcal)} kcal · ${num(s.prot)} g de proteína</p>` : ''}`);
  }

  /* ---------- fotos na tela ---------- */
  const urls = new Map();
  function mostrarFotos() {
    document.querySelectorAll('img[data-foto]:not([src])').forEach(async i => {
      const id = i.dataset.foto;
      try {
        if (!urls.has(id)) { const b = await D.lerFoto(id); if (b) urls.set(id, URL.createObjectURL(b)); }
        if (urls.has(id)) i.src = urls.get(id); else i.alt = 'Foto não encontrada neste aparelho';
      } catch (e) { console.error(e); i.alt = 'Não foi possível abrir a foto'; }
    });
  }

  /* ---------- formulários ---------- */
  const n1 = (nome, v, x = '') => texto(nome, paraCampo(v), `inputmode="decimal" autocomplete="off" ${x}`);
  const area = (nome, v, x = '') => `<textarea name="${nome}" maxlength="5000" ${x}>${esc(v)}</textarea>`;
  const selModo = v => campo('Tipo', `<select name="modo">${opcoes(Object.entries(MODOS), v)}</select>`);
  const FORM = {
    medida: ['medidas', 'Registrar', m => campo('Data', texto('data', m.data, 'type="date" required')) + '<p class="vazio">Preencha só o que quiser acompanhar.</p>' +
      `<div class="dupla">${Object.entries(MEDIDAS).map(([k, [n, u]]) => campo(`${n} (${u})`, n1(k, m[k]))).join('')}</div>`],
    treinoplano: ['treino da semana', 'Novo', p => campo('Nome', texto('nome', p.nome, 'required maxlength="80" placeholder="Ex.: pernas"')) +
      `<div class="dupla">${selModo(p.modo)}${campo('Duração (min)', n1('minutos', p.minutos))}</div>
      <fieldset><legend>Dias</legend><div class="dias">${[[1, 'Seg'], [2, 'Ter'], [3, 'Qua'], [4, 'Qui'], [5, 'Sex'], [6, 'Sáb'], [0, 'Dom']].map(([i, n]) => `<label class="marcar"><input type="checkbox" name="dias" value="${i}" ${p.dias?.includes(i) ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset>
      ${campo('Exercícios', area('exercicios', p.exercicios, 'placeholder="Agachamento 3x12&#10;Leg press 3x10"'))}${p.id ? `<label class="marcar"><input type="checkbox" name="pausado" ${p.pausado ? 'checked' : ''}>Pausar este treino</label>` : ''}`],
    treino: ['treino feito', 'Registrar', t => campo('O que você fez?', texto('nome', t.nome, 'required maxlength="80"')) + `<div class="dupla">${selModo(t.modo)}${campo('Duração (min)', n1('minutos', t.minutos))}</div>${campo('Data', texto('data', t.data, 'type="date" required'))}${campo('Cargas, distância ou como foi', area('nota', t.nota))}`],
    refeicao: ['refeição', 'Nova', r => `<div class="dupla">${campo('Data', texto('data', r.data, 'type="date" required'))}${campo('Momento', `<select name="momento">${opcoes(Object.entries(MOMENTOS), r.momento)}</select>`)}</div>
      ${D.listar('receita').length ? `<div class="dupla">${campo('Receita', `<select name="receitaId">${opcoes([['', 'Nenhuma'], ...D.listar('receita').sort((a, b) => a.nome.localeCompare(b.nome)).map(x => [x.id, x.nome])], r.receitaId)}</select>`)}${campo('Porções', n1('porcoes', r.porcoes || 1))}</div>` : ''}
      ${campo('O que é?', texto('titulo', r.titulo, 'required maxlength="120"'))}<div class="dupla">${campo('Calorias (kcal)', n1('kcal', r.kcal))}${campo('Proteína (g)', n1('proteina', r.proteina))}</div>
      <label class="marcar"><input type="checkbox" name="feita" ${r.feita ? 'checked' : ''}>Já comi</label>`],
    receita: ['receita', 'Nova', r => campo('Nome', texto('nome', r.nome, 'required maxlength="100"')) + `<div class="dupla">${campo('Rende (porções)', n1('porcoes', r.porcoes || 1, 'required'))}${campo('Calorias por porção', n1('kcal', r.kcal))}</div>${campo('Proteína por porção (g)', n1('proteina', r.proteina))}
      ${campo('Ingredientes, um por linha', area('ingredientes', r.ingredientes, 'placeholder="2 ovos&#10;200 g de frango&#10;sal"'))}${campo('Modo de preparo', area('preparo', r.preparo))}`],
    compra: ['item', 'Novo', c => campo('Item', texto('nome', `${paraCampo(c.qtd)} ${c.nome}`.trim(), 'required maxlength="100"'))],
    fitconfig: ['referências do dia', 'Ajustar', c => `<div class="dupla">${campo('Água por dia (ml)', n1('aguaMeta', c.aguaMeta, 'required'))}${campo('Meu copo (ml)', n1('copo', c.copo, 'required'))}${campo('Calorias (opcional)', n1('kcal', c.kcal))}${campo('Proteína em g (opcional)', n1('proteina', c.proteina))}</div><p class="vazio">Use os números indicados por quem acompanha sua saúde.</p>`],
    foto: ['foto', 'Nova', f => (f.id ? `<img class="fotogrande" data-foto="${f.id}" alt="Foto de evolução">` : campo('Foto', '<input type="file" name="arquivo" accept="image/*" required>')) + campo('Data', texto('data', f.data, 'type="date" required')) + campo('Observação', texto('nota', f.nota, 'maxlength="300"'))]
  };

  // Escolher a receita ou mudar as porções preenche nome, calorias e proteína.
  function ajustar(f, alvo) {
    if (!alvo || !['receitaId', 'porcoes'].includes(alvo.name)) return;
    const r = D.ler(f.receitaId.value), q = lerNum(f.porcoes.value);
    if (!r || !q) return;
    if (alvo.name === 'receitaId') f.titulo.value = r.nome;
    f.kcal.value = paraCampo((r.kcal || 0) * q); f.proteina.value = paraCampo((r.proteina || 0) * q);
  }

  const momentoAgora = () => { const h = new Date().getHours(); return h < 11 ? 'cafe' : h < 15 ? 'almoco' : h < 18 ? 'lanche' : 'jantar'; };
  const padrao = (tipo, dia) => {
    const d = dia || (E.aba === 'areas' && E.filtro === 'fitness' ? E.diaFit : hoje());
    return { medida: { data: hoje() }, treinoplano: { modo: 'musculacao' }, treino: { data: d, modo: 'musculacao' }, receita: {}, compra: { nome: '' }, foto: { data: hoje() },
      refeicao: { data: d, momento: momentoAgora(), feita: d === hoje() } }[tipo];
  };

  const numeros = (v, ks) => { for (const k of ks) { if (!(k in v)) continue; v[k] = lerNum(v[k]); if (Number.isNaN(v[k])) return false; } return true; };
  const ERRO = { erro: 'Confira os números. Use, por exemplo, 72,5.' };
  const comprar = nome => { const [qtd, resto] = lerIngrediente(nome); return { nome: resto, qtd }; };
  const PREPARAR = {
    medida(v, id) { const ks = Object.keys(MEDIDAS); if (!numeros(v, ks)) return ERRO; return ks.some(k => v[k]) ? { dados: v, id } : { erro: 'Preencha pelo menos uma medida.' }; },
    treinoplano(v, id, f) {
      if (!numeros(v, ['minutos'])) return ERRO;
      v.dias = new FormData(f).getAll('dias').map(Number); v.pausado = !!v.pausado;
      if (!v.dias.length) return { erro: 'Escolha pelo menos um dia.' };
      if (!id) v.desde = hoje();
      return { dados: v, id };
    },
    async treino(v, id) {
      if (!numeros(v, ['minutos'])) return ERRO;
      const antes = id && D.ler(id);
      // Um treino do plano que muda de data vira registro avulso, para o dia antigo voltar a ficar livre.
      if (antes?.planoId && antes.data !== v.data) { await D.excluir(id); return { dados: { ...v, planoId: '' } }; }
      return { dados: v, id };
    },
    refeicao(v, id) { if (!numeros(v, ['porcoes', 'kcal', 'proteina'])) return ERRO; v.feita = !!v.feita; return { dados: v, id }; },
    receita(v, id) { if (!numeros(v, ['porcoes', 'kcal', 'proteina'])) return ERRO; return v.porcoes ? { dados: v, id } : { erro: 'Informe quantas porções rende.' }; },
    compra: (v, id) => ({ dados: comprar(v.nome), id }),
    fitconfig(v) { if (!numeros(v, ['aguaMeta', 'copo', 'kcal', 'proteina'])) return ERRO; return v.aguaMeta && v.copo ? { dados: v, id: ID_CFG } : { erro: 'Informe a água e o tamanho do copo.' }; },
    async foto(v, id) {
      const { arquivo, ...dados } = v;
      if (id) return { dados, id };
      if (!arquivo?.size) return { erro: 'Escolha uma foto.' };
      const novo = crypto.randomUUID();
      await D.salvarFoto(novo, await reduzir(arquivo));
      E.verFotos = true;
      return { dados, id: novo };
    }
  };

  async function excluir(tipo, id) {
    if (tipo !== 'foto') return '';
    if (!confirm('Excluir esta foto? Não dá para desfazer.')) return 'recusado';
    await D.excluir(id); await D.apagarFoto(id);
    if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
    return 'feito';
  }

  const ACOES = {
    diaFit: b => { E.diaFit = somar(E.diaFit, Number(b.dataset.n)); },
    medida: b => { E.medida = b.dataset.id; },
    todasMedidas: () => { E.todasMedidas = !E.todasMedidas; },
    verFotos: () => { E.verFotos = !E.verFotos; },
    agua: async b => { const d = b.dataset.dia; await D.salvar('agua', { data: d, ml: Math.max(0, aguaDo(d) + Number(b.dataset.n)) }, ID_AGUA(d)); },
    treinar: async b => {
      const { id, dia } = b.dataset, t = ID_TREINO(id, dia), p = D.ler(id), f = D.ler(t);
      if (!f) return D.salvar('treino', { planoId: id, data: dia, nome: p.nome, modo: p.modo, minutos: p.minutos || 0, nota: '' }, t);
      if (!f.nota || confirm('Desmarcar apaga também a observação deste treino. Continuar?')) await D.excluir(t);
    },
    comer: async b => { await D.salvar('refeicao', { feita: !D.ler(b.dataset.id).feita }, b.dataset.id); },
    comprar: async b => { await D.salvar('compra', { feito: !D.ler(b.dataset.id).feito }, b.dataset.id); },
    limparCompras: async () => { for (const c of D.listar('compra').filter(x => x.feito)) await D.excluir(c.id); },
    copiarSemana: async () => {
      const s = segunda(E.diaFit);
      for (const { id, ...r } of refeicoes(somar(s, -7), somar(s, -1))) await D.salvar('refeicao', { ...r, data: somar(r.data, 7), feita: false });
    },
    gerarCompras: async () => {
      const s = segunda(E.diaFit), tot = new Map();
      for (const r of refeicoes(s, somar(s, 6)).filter(x => x.receitaId && !x.feita)) {
        const c = D.ler(r.receitaId); if (!c) continue;
        for (const l of (c.ingredientes || '').split('\n').filter(x => x.trim())) {
          const [q, nome] = lerIngrediente(l), k = nome.toLocaleLowerCase('pt-BR'), t = tot.get(k) || { nome, qtd: 0 };
          t.qtd += q * (r.porcoes || 1) / (c.porcoes || 1); tot.set(k, t);
        }
      }
      for (const [k, t] of tot) {
        const id = D.idFixo(`compra:${s}:${k}`), a = D.ler(id), qtd = Math.round(t.qtd * 100) / 100;
        await D.salvar('compra', { nome: t.nome, qtd, feito: !!a?.feito && a.qtd >= qtd }, id);
      }
    }
  };

  return {
    tela, cartaoHoje, FORM, PREPARAR, ACOES, ajustar, padrao, excluir, mostrarFotos, planosDo, treinosDoDia,
    formConfig: () => ({ ...cfg(), id: '' }),
    novaCompra: nome => D.salvar('compra', { ...comprar(nome), feito: false })
  };
}
