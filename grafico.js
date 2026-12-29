// Gráfico de linha usado nas medidas do corpo e no crescimento do perfil.
// pts: [{ d: 'AAAA-MM-DD', v: número }], em ordem de data.
export const criarGrafico = ({ esc, data, fmt, num }) => (pts, nome, u = '') => {
  const curta = d => fmt(d, { day: 'numeric', month: 'short' }), un = v => `${num(v)} ${u}`.trim();
  const a = pts[0], z = pts.at(-1), t0 = +data(a.d), dt = +data(z.d) - t0, vs = pts.map(p => p.v), min = Math.min(...vs), dv = Math.max(...vs) - min;
  const xy = pts.map(p => [dt ? 3 + (data(p.d) - t0) / dt * 94 : 50, dv ? 90 - (p.v - min) / dv * 80 : 50]);
  const dif = z.v - a.v;
  return `<p class="grande">${un(z.v)}</p><p>${pts.length > 1 ? `${dif > 0 ? '+' : dif < 0 ? '−' : ''}${un(Math.abs(dif))} desde ${fmt(a.d, { day: 'numeric', month: 'long' })}` : `Primeiro registro em ${curta(a.d)}`}</p>
    <div class="graf" role="img" aria-label="${esc(`${nome}: ${pts.slice(-12).map(p => `${curta(p.d)}, ${un(p.v)}`).join('; ')}`)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline vector-effect="non-scaling-stroke" points="${xy.map(p => p.map(v => v.toFixed(2)).join()).join(' ')}"/></svg>${xy.map(([x, y], i) => `<i style="left:${x}%;top:${y}%" title="${curta(pts[i].d)}: ${esc(un(pts[i].v))}"></i>`).join('')}</div>
    <div class="eixo"><span>${curta(a.d)}</span>${dv ? `<span>de ${num(min)} a ${un(min + dv)}</span>` : ''}<span>${pts.length > 1 ? curta(z.d) : ''}</span></div>`;
};
