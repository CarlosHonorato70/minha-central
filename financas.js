// Finanças. Valores sempre em centavos inteiros.
// Regra central: cada gasto conta no mês em que o dinheiro sai. No cartão, é o mês
// em que a fatura vence; nas parcelas, uma por mês.

export const lerValor = s => {
  let t = String(s ?? '').replace(/[R$\s\u00a0]/g, '');
  if (!/^-?[\d.,]+$/.test(t)) return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Math.round(Number(t) * 100);
  return Math.abs(n) <= 1e12 ? n : NaN;
};
const paraCampo = c => c || c === 0 ? (c / 100).toFixed(2).replace('.', ',') : '';
export const real = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const somaMes = (m, n) => { const [a, b] = m.split('-').map(Number); const t = a * 12 + b - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const difMes = (de, ate) => { const [a, b] = de.split('-').map(Number), [c, d] = ate.split('-').map(Number); return (c - a) * 12 + d - b; };
const noMes = (m, dia) => { const [a, b] = m.split('-').map(Number); return `${m}-${String(Math.min(dia, new Date(a, b, 0).getDate())).padStart(2, '0')}`; };

function mesFatura(d, c) {
  let m = d.slice(0, 7);
  if (d >= noMes(m, c.fecha)) m = somaMes(m, 1);
  return c.vence <= c.fecha ? somaMes(m, 1) : m;
}

const PADRAO = [
  ['Moradia', 'pessoal'], ['Mercado', 'pessoal'], ['Restaurantes e delivery', 'pessoal'], ['Transporte', 'pessoal'], ['Saúde', 'pessoal'],
  ['Educação', 'pessoal'], ['Lazer', 'pessoal'], ['Roupas e beleza', 'pessoal'], ['Assinaturas', 'pessoal'], ['Dízimo e doações', 'pessoal'], ['Outros gastos', 'pessoal'],
  ['Ferramentas e software', 'profissional'], ['Marketing', 'profissional'], ['Impostos e taxas', 'profissional'], ['Equipamentos', 'profissional'], ['Outros do trabalho', 'profissional'],
  ['Salário', 'pessoal', 'receita'], ['Trabalhos e clientes', 'profissional', 'receita'], ['Outras receitas', 'pessoal', 'receita']
];
const COFRES = { reserva: 'Reserva', economia: 'Meta de economia', investimento: 'Investimento', compra: 'Compra maior' };

export function criar({ D, esc, hoje, somar, fmt, plural, cartao, vazio, botaoNovo, ico, campo, texto, opcoes, E }) {
  const padroes = PADRAO.map(([nome, perfil, natureza = 'despesa']) => ({ id: D.idFixo(`cat:${nome}`), nome, perfil, natureza }));
  const ID_CFG = D.idFixo('financas'), ID_ORC = m => D.idFixo(`orcamento:${m}`), ID_PAGO = (c, m) => D.idFixo(`pago:${c}:${m}`);
  const mesAtual = () => hoje().slice(0, 7);
  const nomeMes = (m, curto) => fmt(`${m}-01`, curto ? { month: 'short' } : { month: 'long', year: 'numeric' });
  E.mesFin ||= mesAtual(); E.perfil ||= ''; E.finTodos = false;

  /* ---------- cálculos ---------- */
  const cat = id => D.ler(id) || padroes.find(c => c.id === id) || null;
  function categorias(natureza) {
    const m = new Map(padroes.map(c => [c.id, c]));
    D.listar('categoria').forEach(c => m.set(c.id, c));
    return [...m.values()].filter(c => c.natureza === natureza && !c.oculta);
  }

  function ocorrencias(mes) {
    const r = [];
    for (const l of D.listar('lancamento')) {
      const c = (l.cartaoId && D.ler(l.cartaoId)) || null, m0 = l.data.slice(0, 7);
      const k = difMes(c ? mesFatura(l.data, c) : m0, mes), n = l.repete === 'parcelas' ? l.parcelas : 1;
      if (k < 0 || (l.repete !== 'mensal' && k >= n)) continue;
      const dia = noMes(somaMes(m0, k), Number(l.data.slice(8)));
      if (l.repete === 'mensal' && l.ate && dia > l.ate) continue;
      const base = Math.floor(l.valor / n);
      r.push({ l, c, k, n, data: c && n > 1 ? l.data : dia, valor: k === 0 ? l.valor - base * (n - 1) : base });
    }
    return r;
  }
  const soma = (l, f = x => x.valor) => l.reduce((s, x) => s + f(x), 0);

  function resumo(mes) {
    const o = ocorrencias(mes), cofres = new Set(D.listar('cofre').map(c => c.id));
    const mv = D.listar('movimento').filter(x => cofres.has(x.cofreId) && x.data.slice(0, 7) === mes);
    return {
      o, receitas: soma(o.filter(x => x.l.natureza === 'receita')), despesas: soma(o.filter(x => x.l.natureza === 'despesa')),
      guardado: soma(mv, x => x.tipoMov === 'aporte' ? x.valor : x.tipoMov === 'resgate' ? -x.valor : 0)
    };
  }

  function contas(mes) {
    const o = ocorrencias(mes).filter(x => x.l.natureza === 'despesa'), r = [];
    const paga = (chave, padrao) => { const p = D.ler(ID_PAGO(chave, mes)); return p ? !!p.pago : padrao; };
    for (const { l, c, k, n, data, valor } of o) {
      if (c || (!l.repete && data <= l.criado && !D.ler(ID_PAGO(l.id, mes)))) continue;
      r.push({ chave: l.id, mes, titulo: l.titulo + (n > 1 ? ` (${k + 1}/${n})` : ''), valor, vence: data, pago: paga(l.id, data <= l.criado) });
    }
    for (const c of D.listar('cartao')) {
      const valor = soma(o.filter(x => x.c?.id === c.id)), vence = noMes(mes, c.vence);
      if (valor > 0) r.push({ chave: c.id, mes, titulo: `Fatura ${c.nome}`, valor, vence, pago: paga(c.id, vence < c.criado) });
    }
    return r.sort((a, b) => a.vence.localeCompare(b.vence) || a.titulo.localeCompare(b.titulo));
  }
  const pendentes = ate => [-2, -1, 0, 1].flatMap(n => contas(somaMes(mesAtual(), n))).filter(c => !c.pago && c.vence <= ate);

  function limiteUsado(c) {
    let t = 0;
    for (const l of D.listar('lancamento').filter(x => x.cartaoId === c.id)) {
      const n = l.repete === 'parcelas' ? l.parcelas : 1, base = Math.floor(l.valor / n), m0 = l.data.slice(0, 7), f0 = mesFatura(l.data, c);
      const vezes = l.repete === 'mensal' ? Math.max(0, difMes(m0, mesAtual()) + 1) : n;
      for (let k = 0; k < vezes; k++) {
        if (l.repete === 'mensal') { const d = noMes(somaMes(m0, k), Number(l.data.slice(8))); if (d > hoje() || (l.ate && d > l.ate)) break; }
        const m = somaMes(f0, k), p = D.ler(ID_PAGO(c.id, m));
        if (p ? p.pago : noMes(m, c.vence) < c.criado) continue;
        t += k === 0 ? l.valor - base * (n - 1) : base;
      }
    }
    return t;
  }

  // Um mês sem orçamento próprio usa o último que foi definido.
  function orcamento(mes) {
    const o = D.listar('orcamento').filter(x => x.mes <= mes).sort((a, b) => b.mes.localeCompare(a.mes))[0];
    const { geral = 0, ...cats } = o?.valores || {};
    return { cats, geral, total: geral || Object.values(cats).reduce((a, b) => a + b, 0) };
  }

  const saldoCofre = c => (c.inicial || 0) + soma(D.listar('movimento').filter(m => m.cofreId === c.id), m => m.tipoMov === 'resgate' ? -m.valor : m.valor);

  function projecao() {
    const ano = Number(E.mesFin.slice(0, 4)) + (E.mesFin.endsWith('-12') ? 1 : 0), fim = `${ano}-12`;
    const cfg = D.ler(ID_CFG), agora = mesAtual();
    let m = cfg?.mes || (agora > `${ano}-01` ? agora : `${ano}-01`), saldo = cfg?.saldo || 0;
    if (!cfg && agora < m) m = agora;
    const linhas = [];
    for (let i = 0; m <= fim && i < 240; i++, m = somaMes(m, 1)) {
      const r = resumo(m), sai = m >= agora ? Math.max(r.despesas, orcamento(m).total) : r.despesas;
      saldo += r.receitas - sai - r.guardado;
      linhas.push({ m, entra: r.receitas, sai, guarda: r.guardado, saldo });
    }
    return { cfg, fim, linhas: linhas.slice(-13) };
  }

  /* ---------- telas ---------- */
  const valor = (v, x = '') => `<span class="valor ${x}">${real(v)}</span>`;
  const barra = (p, cor) => `<div class="barra"><i style="width:${Math.max(0, Math.min(100, p * 100))}%;${cor ? `background:${cor}` : ''}"></i></div>`;
  const linhaConta = c => `<li class="${c.pago ? 'feita' : c.vence < hoje() ? 'atrasada' : ''}">
    <button class="check" data-acao="pagar" data-id="${c.chave}" data-dia="${c.mes}" aria-pressed="${c.pago}" aria-label="Marcar como paga: ${esc(c.titulo)}"><i>${ico('check')}</i></button>
    <div class="item"><span>${esc(c.titulo)}</span><small>${c.pago ? 'paga' : c.vence < hoje() ? 'atrasada' : 'vence'} · ${fmt(c.vence, { day: 'numeric', month: 'short' })}</small></div>${valor(c.valor)}</li>`;
  const listaContas = l => `<ul class="lista">${l.map(linhaConta).join('')}</ul>`;

  function blocoOrcamento(r) {
    const o = orcamento(E.mesFin), resta = o.total - r.despesas;
    const acao = `<button class="link" data-acao="orcamento">${o.total ? 'Ajustar' : 'Definir'}</button>`;
    if (!o.total) return cartao('Quanto posso gastar?', vazio('Defina um orçamento para ver quanto ainda resta no mês.') + `<p style="margin-top:14px">${real(r.despesas)} em gastos até agora.</p>`, { acao, classe: 'destaque' });
    return cartao(resta >= 0 ? 'Ainda posso gastar' : 'Passei do orçamento', `<p class="grande">${real(Math.abs(resta))}</p>${barra(r.despesas / o.total)}
      <p style="margin-top:10px">${real(r.despesas)} usados ou comprometidos, de ${real(o.total)}.</p>`, { acao, classe: 'destaque' });
  }

  function blocoLancamentos(r) {
    const l = r.o.filter(x => !E.perfil || cat(x.l.categoriaId)?.perfil === E.perfil).sort((a, b) => b.data.localeCompare(a.data) || a.l.titulo.localeCompare(b.l.titulo));
    const ver = E.finTodos ? l : l.slice(0, 10);
    const f = `<div class="pilulas" style="margin-bottom:8px">${[['', 'Todos'], ['pessoal', 'Pessoal'], ['profissional', 'Profissional']].map(([k, n]) => `<button class="pilula" data-acao="finPerfil" data-id="${k}" aria-pressed="${E.perfil === k}">${n}</button>`).join('')}</div>`;
    return cartao('Lançamentos', f + (l.length ? `<ul class="lista">${ver.map(x => `<li><button class="item" data-acao="editar" data-tipo="lancamento" data-id="${x.l.id}"><span>${esc(x.l.titulo)}</span>
      <small>${esc([fmt(x.data, { day: 'numeric', month: 'short' }), cat(x.l.categoriaId)?.nome || 'Sem categoria', x.c?.nome, x.n > 1 && `parcela ${x.k + 1} de ${x.n}`, x.l.repete === 'mensal' && 'todo mês'].filter(Boolean).join(' · '))}</small></button>
      ${x.l.natureza === 'receita' ? `<span class="valor entra">+ ${real(x.valor)}</span>` : valor(x.valor)}</li>`).join('')}</ul>${l.length > 10 ? `<button class="link" data-acao="finTodos">${E.finTodos ? 'Mostrar menos' : `Ver todos (${l.length})`}</button>` : ''}` : vazio('Nenhum lançamento neste mês.')), { acao: botaoNovo('lancamento') });
  }

  function blocoCategorias(r) {
    const o = orcamento(E.mesFin).cats, tot = {};
    r.o.filter(x => x.l.natureza === 'despesa').forEach(x => { tot[x.l.categoriaId] = (tot[x.l.categoriaId] || 0) + x.valor; });
    const ids = [...new Set([...Object.keys(tot), ...Object.keys(o).filter(k => o[k])])].filter(id => !E.perfil || cat(id)?.perfil === E.perfil).sort((a, b) => (tot[b] || 0) - (tot[a] || 0));
    const max = Math.max(1, ...ids.map(i => tot[i] || 0));
    return cartao('Gastos por categoria', ids.length ? ids.map(id => {
      const g = tot[id] || 0, lim = o[id], c = cat(id), passou = lim && g > lim;
      return `<div class="meta"><div class="linha"><button class="item" ${c ? `data-acao="editar" data-tipo="categoria" data-id="${esc(id)}"` : 'disabled'}><span>${esc(c?.nome || 'Sem categoria')}</span>${lim ? `<small>${passou ? `${real(g - lim)} acima do limite` : `restam ${real(lim - g)} de ${real(lim)}`}</small>` : ''}</button>${valor(g)}</div>
        ${barra(lim ? g / lim : g / max, passou ? '' : lim ? 'var(--verde)' : '#7ba7c0')}</div>`;
    }).join('') : vazio('O gráfico aparece com o primeiro gasto.'), { acao: botaoNovo('categoria', 'Nova categoria') });
  }

  function blocoCartoes(r) {
    const cs = D.listar('cartao').sort((a, b) => a.nome.localeCompare(b.nome));
    return cartao('Cartões', cs.length ? cs.map(c => {
      const f = soma(r.o.filter(x => x.c?.id === c.id && x.l.natureza === 'despesa')), u = limiteUsado(c);
      return `<div class="meta"><div class="linha"><button class="item" data-acao="editar" data-tipo="cartao" data-id="${c.id}"><span>${esc(c.nome)}</span><small>fecha dia ${c.fecha} · vence dia ${c.vence}</small></button>${valor(f)}</div>
        ${c.limite ? `${barra(u / c.limite)}<small class="vazio">${real(u)} do limite de ${real(c.limite)} em uso</small>` : ''}</div>`;
    }).join('') : vazio('Cadastre um cartão para acompanhar as faturas.'), { acao: botaoNovo('cartao') });
  }

  function blocoCofres() {
    const cs = D.listar('cofre').map(c => ({ ...c, saldo: saldoCofre(c) })).sort((a, b) => a.tipoCofre.localeCompare(b.tipoCofre) || a.nome.localeCompare(b.nome));
    const mvs = D.listar('movimento'), NOME = { aporte: 'Guardei', resgate: 'Retirei', rendimento: 'Rendimento' };
    return cartao('Reserva, investimentos e planos', cs.length ? `<p class="grande">${real(soma(cs, c => c.saldo))}</p>${cs.map(c => {
      const falta = (c.alvo || 0) - c.saldo, meses = c.prazo ? Math.max(1, difMes(mesAtual(), c.prazo.slice(0, 7))) : 0;
      const m = mvs.filter(x => x.cofreId === c.id).sort((a, b) => b.data.localeCompare(a.data));
      const rend = soma(m.filter(x => x.tipoMov === 'rendimento'));
      const info = [COFRES[c.tipoCofre], c.alvo && `alvo de ${real(c.alvo)}`, c.prazo && `até ${fmt(c.prazo, { month: 'short', year: 'numeric' })}`, rend && `rendeu ${real(rend)}`].filter(Boolean).join(' · ');
      return `<div class="meta"><div class="linha"><button class="item" data-acao="editar" data-tipo="cofre" data-id="${c.id}"><span>${esc(c.nome)}</span><small>${esc(info)}</small></button>${valor(c.saldo)}</div>
        ${c.alvo ? barra(c.saldo / c.alvo, 'var(--verde)') : ''}
        ${c.alvo && falta <= 0 ? '<p>Alvo alcançado.</p>' : falta > 0 && meses ? `<p class="vazio">${c.prazo < hoje() ? `Prazo encerrado. Faltam ${real(falta)}.` : `Guarde ${real(Math.ceil(falta / meses))} por mês para chegar lá.`}</p>` : ''}
        <p style="margin-top:8px"><button class="link" data-acao="novo" data-tipo="movimento" data-id="${c.id}">Registrar movimento</button></p>
        ${m.length ? `<details><summary>${plural(m.length, 'movimento', 'movimentos')}</summary><ul class="lista">${m.slice(0, 40).map(x => `<li><button class="item" data-acao="editar" data-tipo="movimento" data-id="${x.id}"><span>${NOME[x.tipoMov]}</span><small>${fmt(x.data, { day: 'numeric', month: 'short', year: 'numeric' })}</small></button>${valor(x.tipoMov === 'resgate' ? -x.valor : x.valor)}</li>`).join('')}</ul></details>` : ''}</div>`;
    }).join('')}` : vazio('Crie uma reserva, um investimento ou o plano de uma compra maior.'), { acao: botaoNovo('cofre') });
  }

  function blocoComparativo(r) {
    const ms = [-5, -4, -3, -2, -1, 0].map(n => somaMes(E.mesFin, n)).map(m => ({ m, ...(m === E.mesFin ? r : resumo(m)) }));
    const max = Math.max(1, ...ms.flatMap(x => [x.receitas, x.despesas])), ant = ms[4], d = r.despesas - ant.despesas;
    const frase = ant.despesas ? `${d === 0 ? 'Mesmo gasto de' : `${real(Math.abs(d))} ${d > 0 ? 'a mais' : 'a menos'} em gastos do que em`} ${nomeMes(ant.m)}.` : 'O mês anterior ainda não tem gastos para comparar.';
    const curto = v => (v / 100).toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
    return cartao('Comparativo entre meses', `<p style="margin-bottom:12px">${frase}</p><div class="colunas pares" role="img" aria-label="${ms.map(x => `${nomeMes(x.m)}: entrou ${real(x.receitas)}, saiu ${real(x.despesas)}`).join('; ')}">${ms.map(x => `<div><span class="par"><b><small>${curto(x.receitas)}</small><i class="v" style="height:${x.receitas / max * 100}px"></i></b><b><small>${curto(x.despesas)}</small><i style="height:${x.despesas / max * 100}px"></i></b></span>${nomeMes(x.m, true)}</div>`).join('')}</div>
      <p class="legenda"><i class="v"></i> Entrou <i></i> Saiu</p>`);
  }

  function blocoProjecao() {
    const p = projecao();
    return cartao(`Projeção até ${nomeMes(p.fim)}`, (p.linhas.length ? `<div class="rolar"><table><thead><tr><th>Mês</th><th>${p.cfg ? 'Saldo' : 'Acumulado'}</th><th>Entra</th><th>Sai</th><th>Guarda</th></tr></thead><tbody>${p.linhas.map(x => `<tr><td>${fmt(`${x.m}-01`, { month: 'short', year: '2-digit' })}</td><td class="${x.saldo < 0 ? 'negativo' : ''}"><strong>${real(x.saldo)}</strong></td><td>${real(x.entra)}</td><td>${real(x.sai)}</td><td>${real(x.guarda)}</td></tr>`).join('')}</tbody></table></div>` : vazio('O saldo inicial é posterior a este período.'))
      + `<p class="vazio" style="margin-top:12px">Usa o que já está lançado, repetido ou parcelado. De ${nomeMes(mesAtual())} em diante, considera o orçamento inteiro como gasto, se ele for maior.${p.cfg ? '' : ' Informe o saldo em conta para ver valores reais.'}</p>`,
      { acao: `<button class="link" data-acao="saldo">${p.cfg ? 'Ajustar saldo' : 'Informar saldo'}</button>`, classe: 'larga' });
  }

  function tela() {
    const r = resumo(E.mesFin), cs = contas(E.mesFin);
    return `<div class="mesfin"><button class="redondo" data-acao="finMes" data-n="-1" aria-label="Mês anterior">${ico('antes')}</button><h2>${nomeMes(E.mesFin)}</h2><button class="redondo" data-acao="finMes" data-n="1" aria-label="Próximo mês">${ico('depois')}</button></div>
    <div class="grade" style="margin-bottom:16px">${blocoOrcamento(r)}
    ${cartao('Resumo do mês', `<dl class="trio"><div><dt>Entrou</dt><dd>${real(r.receitas)}</dd></div><div><dt>Saiu</dt><dd>${real(r.despesas)}</dd></div><div><dt>Guardei</dt><dd>${real(r.guardado)}</dd></div><div><dt>Sobra</dt><dd class="${r.receitas - r.despesas - r.guardado < 0 ? 'negativo' : ''}">${real(r.receitas - r.despesas - r.guardado)}</dd></div></dl>`)}
    ${blocoLancamentos(r)}
    ${cartao('Contas do mês', cs.length ? listaContas(cs) : vazio('Contas fixas, parceladas, futuras e faturas aparecem aqui.'))}
    ${blocoCategorias(r)}${blocoCartoes(r)}${blocoCofres()}${blocoComparativo(r)}${blocoProjecao()}</div>`;
  }

  /* ---------- formulários ---------- */
  const dinheiro = (n, v, x = '') => texto(n, paraCampo(v), `inputmode="decimal" placeholder="0,00" autocomplete="off" ${x}`);
  const FORM = {
    lancamento: ['lançamento', 'Novo', l => `<div class="dupla">${campo('Tipo', `<select name="natureza">${opcoes([['despesa', 'Gasto'], ['receita', 'Receita']], l.natureza)}</select>`)}
      ${campo('<span data-rotulo>Valor</span>', dinheiro('valor', l.valor, 'required'))}</div>
      ${campo('Descrição', texto('titulo', l.titulo, 'required maxlength="120"'))}
      <div class="dupla">${campo('Data', texto('data', l.data, 'type="date" required'))}${campo('Categoria', `<select name="categoriaId" data-valor="${esc(l.categoriaId)}"></select>`)}</div>
      <div data-se="cartao">${campo('Pago com', `<select name="cartaoId">${opcoes([['', 'Conta, Pix ou dinheiro'], ...D.listar('cartao').map(c => [c.id, c.nome])], l.cartaoId)}</select>`)}</div>
      <div class="dupla">${campo('Repetição', `<select name="repete">${opcoes([['', 'Uma vez'], ['mensal', 'Todo mês'], ['parcelas', 'Parcelado']], l.repete)}</select>`)}
      <div data-se="parcelas">${campo('Parcelas', texto('parcelas', l.parcelas || 2, 'type="number" min="2" max="120" step="1"'))}</div>
      <div data-se="mensal">${campo('Repete até', texto('ate', l.ate, 'type="date"'))}</div></div>`],
    cartao: ['cartão', 'Novo', c => campo('Nome do cartão', texto('nome', c.nome, 'required maxlength="40"')) + '<p class="vazio">Não informe o número do cartão.</p>' +
      `<div class="dupla">${campo('Dia em que fecha', texto('fecha', c.fecha, 'type="number" min="1" max="31" required'))}${campo('Dia em que vence', texto('vence', c.vence, 'type="number" min="1" max="31" required'))}</div>${campo('Limite (opcional)', dinheiro('limite', c.limite || null))}`],
    categoria: ['categoria', 'Nova', c => campo('Nome', texto('nome', c.nome, 'required maxlength="40"')) +
      `<div class="dupla">${campo('Tipo', `<select name="natureza" ${c.id ? 'disabled' : ''}>${opcoes([['despesa', 'Gasto'], ['receita', 'Receita']], c.natureza)}</select>`)}${campo('Uso', `<select name="perfil">${opcoes([['pessoal', 'Pessoal'], ['profissional', 'Profissional']], c.perfil)}</select>`)}</div>`],
    cofre: ['plano', 'Novo', c => campo('Nome', texto('nome', c.nome, 'required maxlength="80" placeholder="Ex.: reserva de emergência"')) +
      campo('Tipo', `<select name="tipoCofre">${opcoes(Object.entries(COFRES), c.tipoCofre)}</select>`) + campo('Quanto já havia guardado', dinheiro('inicial', c.inicial || null)) +
      `<div class="dupla">${campo('Alvo (opcional)', dinheiro('alvo', c.alvo || null))}${campo('Prazo (opcional)', texto('prazo', c.prazo, 'type="date"'))}</div>`],
    movimento: ['movimento', 'Novo', m => `<p>${esc(D.ler(m.cofreId)?.nome)}</p><input type="hidden" name="cofreId" value="${esc(m.cofreId)}">` +
      campo('O que aconteceu?', `<select name="tipoMov">${opcoes([['aporte', 'Guardei dinheiro'], ['resgate', 'Retirei dinheiro'], ['rendimento', 'Rendeu ou perdeu valor']], m.tipoMov)}</select>`) +
      `<div class="dupla">${campo('Valor', dinheiro('valor', m.valor, 'required'))}${campo('Data', texto('data', m.data, 'type="date" required'))}</div><p class="vazio">Para uma perda, use o sinal de menos. Não lance o mesmo valor como gasto.</p>`],
    orcamento: ['orçamento', 'Definir', o => { const a = orcamento(o.mes); return `<input type="hidden" name="mes" value="${o.mes}"><p>Vale de ${nomeMes(o.mes)} em diante, até você mudar.</p>
      ${campo('Limite total do mês (opcional)', dinheiro('geral', a.geral || null))}<p class="vazio">Sem limite total, vale a soma das categorias.</p>
      ${categorias('despesa').map(c => `<label class="lado"><span>${esc(c.nome)}</span>${dinheiro(`cat_${c.id}`, a.cats[c.id] || null)}</label>`).join('')}`; }],
    finconfig: ['saldo em conta', 'Informar', c => `<p>Some o que havia nas suas contas no primeiro dia do mês escolhido, sem reserva e investimentos.</p><div class="dupla">${campo('Saldo', dinheiro('saldo', c.saldo, 'required'))}${campo('Data no mês', texto('dataRef', `${c.mes}-01`, 'type="date" required'))}</div>`]
  };

  function ajustar(f) {
    const nat = f.natureza.value, rep = f.repete.value, s = f.categoriaId, v = s.value || s.dataset.valor;
    const cs = categorias(nat).map(c => [c.id, c.nome]), atual = cat(v);
    if (atual?.oculta && atual.natureza === nat) cs.push([v, atual.nome]);
    s.innerHTML = opcoes(cs, v);
    f.querySelector('[data-rotulo]').textContent = rep === 'parcelas' ? 'Valor total' : 'Valor';
    const m = { cartao: nat === 'despesa', parcelas: rep === 'parcelas', mensal: rep === 'mensal' };
    f.querySelectorAll('[data-se]').forEach(x => { x.hidden = !m[x.dataset.se]; });
    f.parcelas.disabled = !m.parcelas;
  }

  const padrao = (tipo, dia, id) => ({
    lancamento: { natureza: 'despesa', data: dia || (E.aba === 'areas' && E.filtro === 'financas' && E.mesFin !== mesAtual() ? `${E.mesFin}-01` : hoje()) },
    cartao: {}, categoria: { natureza: 'despesa', perfil: 'pessoal' }, cofre: { tipoCofre: 'reserva' }, movimento: { cofreId: id, tipoMov: 'aporte', data: hoje() }
  }[tipo]);

  // Cada função valida e devolve { erro } ou { dados, id, aviso }.
  const opcional = v => v?.trim() ? lerValor(v) : 0;
  const ruim = n => !Number.isFinite(n) || n < 0;
  const PREPARAR = {
    async lancamento(v, id) {
      v.valor = lerValor(v.valor);
      if (ruim(v.valor) || !v.valor) return { erro: 'Informe um valor maior que zero, como 49,90.' };
      if (v.natureza === 'receita') v.cartaoId = '';
      v.parcelas = v.repete === 'parcelas' ? Number(v.parcelas) : 1;
      if (v.repete !== 'mensal') v.ate = '';
      if (v.ate && v.ate < v.data) return { erro: 'A repetição termina antes de começar.' };
      const antes = id && D.ler(id), corte = `${mesAtual()}-01`;
      if (!id) v.criado = hoje();
      if (antes?.repete === 'mensal' && v.repete === 'mensal' && antes.valor !== v.valor && antes.data < corte && v.data < corte && (!v.ate || v.ate >= corte)
        && confirm('O valor mudou. Usar o novo valor só deste mês em diante e manter o histórico?\n\nCancelar aplica o novo valor também aos meses anteriores.')) {
        const novo = crypto.randomUUID(), pg = D.ler(ID_PAGO(id, mesAtual()));
        await D.salvar('lancamento', { ate: somar(corte, -1) }, id);
        if (pg) await D.salvar('pago', { chave: novo, mes: mesAtual(), pago: pg.pago }, ID_PAGO(novo, mesAtual()));
        return { dados: { ...v, data: noMes(mesAtual(), Number(v.data.slice(8))), criado: antes.criado }, id: novo };
      }
      const c = v.cartaoId && D.ler(v.cartaoId);
      return { dados: v, id, aviso: c ? `Salvo na fatura de ${nomeMes(mesFatura(v.data, c))}.` : '' };
    },
    cartao(v, id) {
      v.fecha = Number(v.fecha); v.vence = Number(v.vence); v.limite = opcional(v.limite);
      if (ruim(v.limite)) return { erro: 'Confira o limite.' };
      if (!id) v.criado = hoje();
      return { dados: v, id };
    },
    categoria: (v, id) => ({ dados: { ...(id ? cat(id) : {}), ...v }, id }),
    cofre(v, id) {
      v.alvo = opcional(v.alvo); v.inicial = opcional(v.inicial);
      return ruim(v.alvo) || ruim(v.inicial) ? { erro: 'Confira os valores.' } : { dados: v, id };
    },
    movimento(v, id) {
      v.valor = lerValor(v.valor);
      if (!v.valor || (v.tipoMov !== 'rendimento' && v.valor < 0)) return { erro: 'Informe um valor maior que zero.' };
      return { dados: v, id };
    },
    orcamento(v) {
      const valores = {};
      for (const [k, x] of Object.entries(v)) {
        if (k === 'mes') continue;
        const n = opcional(x);
        if (ruim(n)) return { erro: 'Confira os valores do orçamento.' };
        if (n) valores[k.replace('cat_', '')] = n;
      }
      return { dados: { mes: v.mes, valores }, id: ID_ORC(v.mes) };
    },
    finconfig(v) {
      const saldo = lerValor(v.saldo);
      return Number.isFinite(saldo) ? { dados: { saldo, mes: v.dataRef.slice(0, 7) }, id: ID_CFG } : { erro: 'Confira o saldo.' };
    }
  };

  // Devolve true quando já resolveu a exclusão (ou a recusou).
  async function excluir(tipo, id, avisar) {
    if (tipo === 'cartao' && D.listar('lancamento').some(l => l.cartaoId === id)) { avisar('Este cartão tem lançamentos. Mude ou exclua-os antes.'); return 'recusado'; }
    if (tipo === 'categoria') { if (!confirm('Tirar esta categoria das opções? Os lançamentos antigos continuam com ela.')) return 'recusado'; await D.salvar('categoria', { ...cat(id), oculta: true }, id); return 'feito'; }
    if (tipo === 'cofre') { if (!confirm('Excluir este plano e todos os movimentos dele?')) return 'recusado'; for (const m of D.listar('movimento').filter(x => x.cofreId === id)) await D.excluir(m.id); await D.excluir(id); return 'feito'; }
    if (tipo === 'lancamento' && D.ler(id)?.repete) { if (!confirm('Isso apaga todos os meses deste lançamento, inclusive os anteriores. Para só encerrar uma conta mensal, cancele e preencha "Repete até".')) return 'recusado'; await D.excluir(id); return 'feito'; }
    return '';
  }

  const ACOES = {
    finMes: b => { E.mesFin = somaMes(E.mesFin, Number(b.dataset.n)); E.finTodos = false; },
    finPerfil: b => { E.perfil = b.dataset.id; },
    finTodos: () => { E.finTodos = !E.finTodos; },
    pagar: async b => { const { id, dia } = b.dataset; await D.salvar('pago', { chave: id, mes: dia, pago: b.getAttribute('aria-pressed') !== 'true' }, ID_PAGO(id, dia)); }
  };

  return {
    tela, FORM, PREPARAR, ACOES, ajustar, padrao, excluir, contas, listaContas,
    obter: (tipo, id) => tipo === 'categoria' ? cat(id) : null,
    alimentacao: () => {
      const ids = ['Mercado', 'Restaurantes e delivery'].map(n => D.idFixo(`cat:${n}`)), { cats } = orcamento(mesAtual());
      return { gasto: soma(resumo(mesAtual()).o.filter(x => x.l.natureza === 'despesa' && ids.includes(x.l.categoriaId))), limite: ids.reduce((s, i) => s + (cats[i] || 0), 0) };
    },
    pendentes: () => pendentes(somar(hoje(), 7)),
    resumoMes: m => { const { receitas, despesas, guardado } = resumo(m); return { receitas, despesas, guardado, limite: orcamento(m).total }; },
    formSaldo: () => D.ler(ID_CFG) ? { ...D.ler(ID_CFG), id: '' } : { mes: mesAtual() },
    livre: () => { const o = orcamento(mesAtual()); return o.total ? o.total - resumo(mesAtual()).despesas : null; }
  };
}
