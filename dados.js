// Camada de dados: tudo passa por aqui. Cada registro já tem o formato da tabela
// "registros" do Supabase, para a sincronização entrar sem mudar as telas.
const NOME_DB = 'minha-central';
let db;
const cache = new Map();
const ouvintes = new Set();
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('minha-central') : null;

const pedido = r => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });

export async function abrir() {
  const req = indexedDB.open(NOME_DB, 1);
  req.onupgradeneeded = () => req.result.createObjectStore('registros', { keyPath: 'id' });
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
  await gravar([{ id, tipo, dados: novo, excluido: false, alterado_em: new Date().toISOString(), sujo: true }]);
  return id;
}

export async function excluir(id) {
  const r = cache.get(id);
  if (r) await gravar([{ ...r, excluido: true, alterado_em: new Date().toISOString(), sujo: true }]);
}

export const total = () => [...cache.values()].filter(r => !r.excluido).length;

export const exportar = () => ({
  app: 'minha-central', versao: 1, exportadoEm: new Date().toISOString(),
  registros: [...cache.values()].map(({ sujo, ...r }) => r)
});

const TIPOS = ['tarefa', 'evento', 'habito', 'check', 'meta', 'dia', 'config',
  'lancamento', 'cartao', 'categoria', 'orcamento', 'cofre', 'movimento', 'pago', 'finconfig'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export async function importar(obj) {
  if (obj?.app !== 'minha-central' || !Array.isArray(obj.registros)) throw new Error('Este arquivo não é um backup da Minha Central.');
  const valido = r => r && UUID.test(r.id) && TIPOS.includes(r.tipo) && r.dados && typeof r.dados === 'object'
    && !Array.isArray(r.dados) && !isNaN(Date.parse(r.alterado_em));
  if (!obj.registros.every(valido)) throw new Error('O backup está danificado. Nada foi alterado.');
  // Junta com o que já existe: vale a versão mais recente de cada item.
  const novos = obj.registros.filter(r => {
    const a = cache.get(r.id);
    return !a || Date.parse(r.alterado_em) > Date.parse(a.alterado_em);
  }).map(r => ({ id: r.id, tipo: r.tipo, dados: r.dados, excluido: !!r.excluido, alterado_em: r.alterado_em, sujo: true }));
  if (novos.length) await gravar(novos);
  return novos.length;
}
