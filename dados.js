// Camada de dados: tudo passa por aqui. Cada registro já tem o formato da tabela
// "registros" do Supabase, para a sincronização entrar sem mudar as telas.
const NOME_DB = 'minha-central';
let db;
const cache = new Map();
const ouvintes = new Set();
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('minha-central') : null;

const pedido = r => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });

export async function abrir() {
  const req = indexedDB.open(NOME_DB, 2);
  req.onupgradeneeded = () => {
    const b = req.result;
    if (!b.objectStoreNames.contains('registros')) b.createObjectStore('registros', { keyPath: 'id' });
    if (!b.objectStoreNames.contains('fotos')) b.createObjectStore('fotos'); // id do registro -> imagem
  };
  db = await pedido(req);
  db.onversionchange = () => db.close();
  await recarregar();
  if (canal) canal.onmessage = async () => { await recarregar(); ouvintes.forEach(f => f()); };
}

async function recarregar() {
  const todos = await pedido(db.transaction('registros').objectStore('registros').getAll());
  cache.clear();
  todos.forEach(r => cache.set(r.id, r));
}

export const aoMudarFora = f => ouvintes.add(f);

function gravar(lista) {
  return new Promise((ok, erro) => {
    const tx = db.transaction('registros', 'readwrite');
    lista.forEach(r => tx.objectStore('registros').put(r));
    tx.oncomplete = () => { lista.forEach(r => cache.set(r.id, r)); canal?.postMessage(1); ok(); };
    tx.onerror = tx.onabort = () => erro(tx.error);
  });
}

// Lê e grava na mesma transação: a sincronização nunca passa por cima do que a
// pessoa acabou de salvar.
function trocar(itens, f) {
  return new Promise((ok, erro) => {
    const tx = db.transaction('registros', 'readwrite'), s = tx.objectStore('registros'), novos = [];
    for (const x of itens) s.get(x.id).onsuccess = e => { const n = f(e.target.result, x); if (n) { s.put(n); novos.push(n); } };
    tx.oncomplete = () => { novos.forEach(r => cache.set(r.id, r)); if (novos.length) canal?.postMessage(1); ok(novos); };
    tx.onerror = tx.onabort = () => erro(tx.error);
  });
}
let avisarGravacao = () => {};
export const aoGravar = f => { avisarGravacao = f; };
export const vazio = () => cache.size === 0;
export const brutos = () => [...cache.values()];
export const pendentes = () => brutos().filter(r => r.sujo).map(r => ({ ...r }));
export const marcarEnviados = l => trocar(l, (a, x) => a && a.alterado_em === x.alterado_em ? { ...a, sujo: false, fotoNuvem: x.fotoNuvem } : a && x.fotoNuvem ? { ...a, fotoNuvem: true } : null);
export const marcarTudoPendente = () => trocar(brutos(), a => a && { ...a, sujo: true, fotoNuvem: false });
export async function receber(l) {
  const novos = await trocar(l.filter(r => UUID.test(r.id) && TIPOS.includes(r.tipo) && r.dados && typeof r.dados === 'object'), (a, r) =>
    a && Date.parse(a.alterado_em) >= Date.parse(r.alterado_em) ? null
      : { id: r.id, tipo: r.tipo, dados: r.dados, excluido: !!r.excluido, alterado_em: new Date(r.alterado_em).toISOString(), sujo: false, fotoNuvem: true });
  const mortas = novos.filter(r => r.excluido && ['foto', 'referencia', 'memoria'].includes(r.tipo));
  if (mortas.length) await mexerFotos(s => mortas.forEach(r => s.delete(r.id)));
  return novos.length;
}
export async function limpar() {
  await new Promise((ok, erro) => {
    const tx = db.transaction(['registros', 'fotos'], 'readwrite');
    tx.objectStore('registros').clear(); tx.objectStore('fotos').clear();
    tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => erro(tx.error);
  });
  cache.clear(); canal?.postMessage(1);
}
export const fotosGuardadas = () => pedido(db.transaction('fotos').objectStore('fotos').getAllKeys());
// Sempre depois da versão anterior, mesmo que o relógio do aparelho esteja atrasado.
const agora = antes => new Date(Math.max(Date.now(), antes ? Date.parse(antes.alterado_em) + 1 : 0)).toISOString();

// Mesmo texto gera sempre o mesmo id: evita duplicar o "dia" ou a marcação de um
// hábito quando dois aparelhos registram a mesma coisa.
export function idFixo(texto) {
  const h = [1779033703, 3144134277, 1013904242, 2773480762];
  const m = [597399067, 2869860233, 951274213, 2716044179];
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    for (let j = 0; j < 4; j++) h[j] = h[(j + 1) % 4] ^ Math.imul(h[j] ^ c, m[j]);
  }
  const x = h.map(n => (n >>> 0).toString(16).padStart(8, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-8${x.slice(13, 16)}-a${x.slice(17, 20)}-${x.slice(20, 32)}`;
}

export const listar = tipo => [...cache.values()].filter(r => r.tipo === tipo && !r.excluido).map(r => ({ ...r.dados, id: r.id }));
export function ler(id) {
  const r = cache.get(id);
  return r && !r.excluido ? { ...r.dados, id: r.id } : null;
}

export async function salvar(tipo, dados, id = crypto.randomUUID()) {
  const antes = cache.get(id);
  const novo = { ...(antes && !antes.excluido ? antes.dados : {}), ...dados };
  delete novo.id;
  await gravar([{ id, tipo, dados: novo, excluido: false, alterado_em: agora(antes), sujo: true, fotoNuvem: !!antes?.fotoNuvem && !!antes.dados.temFoto === !!novo.temFoto }]);
  avisarGravacao();
  return id;
}

export async function excluir(id) {
  const r = cache.get(id);
  if (r) { await gravar([{ ...r, excluido: true, alterado_em: agora(r), sujo: true }]); avisarGravacao(); }
}

export const total = () => [...cache.values()].filter(r => !r.excluido).length;

function mexerFotos(f) {
  return new Promise((ok, erro) => {
    const tx = db.transaction('fotos', 'readwrite');
    f(tx.objectStore('fotos'));
    tx.oncomplete = () => ok();
    tx.onerror = tx.onabort = () => erro(tx.error);
  });
}
export const salvarFoto = (id, blob) => mexerFotos(s => s.put(blob, id));
export const apagarFoto = id => mexerFotos(s => s.delete(id));
export const lerFoto = id => pedido(db.transaction('fotos').objectStore('fotos').get(id));

const paraTexto = blob => new Promise((ok, erro) => {
  const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = () => erro(l.error); l.readAsDataURL(blob);
});
function paraBlob(t) {
  const b = atob(t.slice(t.indexOf(',') + 1)), u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return new Blob([u], { type: 'image/jpeg' });
}

export async function exportar() {
  const fotos = {};
  for (const f of [...listar('foto'), ...[...listar('referencia'), ...listar('memoria')].filter(r => r.temFoto)]) { const b = await lerFoto(f.id); if (b) fotos[f.id] = await paraTexto(b); }
  return {
    app: 'minha-central', versao: 1, exportadoEm: new Date().toISOString(),
    registros: [...cache.values()].map(({ sujo, fotoNuvem, ...r }) => r), fotos
  };
}

const TIPOS = ['tarefa', 'evento', 'habito', 'check', 'meta', 'dia', 'config',
  'lancamento', 'cartao', 'categoria', 'orcamento', 'cofre', 'movimento', 'pago', 'finconfig',
  'medida', 'treinoplano', 'treino', 'agua', 'refeicao', 'receita', 'compra', 'foto', 'fitconfig',
  'conteudo', 'referencia', 'perfil', 'contconfig', 'plano', 'leitura', 'devocional', 'versiculo', 'oracao',
  'revisao', 'fechamento', 'ano', 'memoria', 'capsula'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export async function importar(obj) {
  if (obj?.app !== 'minha-central' || !Array.isArray(obj.registros)) throw new Error('Este arquivo não é um backup da Minha Central.');
  const valido = r => r && UUID.test(r.id) && TIPOS.includes(r.tipo) && r.dados && typeof r.dados === 'object'
    && !Array.isArray(r.dados) && !isNaN(Date.parse(r.alterado_em));
  if (!obj.registros.every(valido)) throw new Error('O backup está danificado. Nada foi alterado.');
  const imagens = Object.entries(obj.fotos || {});
  if (!imagens.every(([id, t]) => UUID.test(id) && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(t))) throw new Error('As fotos do backup estão danificadas. Nada foi alterado.');
  // Junta com o que já existe: vale a versão mais recente de cada item.
  const novos = obj.registros.filter(r => {
    const a = cache.get(r.id);
    return !a || Date.parse(r.alterado_em) > Date.parse(a.alterado_em);
  }).map(r => ({ id: r.id, tipo: r.tipo, dados: r.dados, excluido: !!r.excluido, alterado_em: r.alterado_em, sujo: true }));
  const blobs = imagens.map(([id, t]) => [id, paraBlob(t)]);
  if (novos.length) await gravar(novos);
  const mortas = novos.filter(r => ['foto', 'referencia', 'memoria'].includes(r.tipo) && r.excluido);
  const vivas = blobs.filter(([id]) => ler(id));
  if (mortas.length || vivas.length) await mexerFotos(s => { mortas.forEach(r => s.delete(r.id)); vivas.forEach(([id, b]) => s.put(b, id)); });
  avisarGravacao();
  return novos.length;
}
