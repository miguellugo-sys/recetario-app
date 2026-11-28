window.recalcularPax = () => {
  if (!window.recetaActual) return;
  const pax = parseFloat(document.getElementById('input-pax').value) || 0.1;
  document.getElementById('display-pax').innerText = pax.toLocaleString('en-US');
  window.rendimientosDeseados = {};
  window.renderizarBloquesVisor(pax);
};

window.modificarRendimientoBloque = (index, valor) => {
  let val = parseFloat(valor);
  if (isNaN(val) || val <= 0) val = 1;
  window.rendimientosDeseados[index] = val;
  const paxGlobal = parseFloat(document.getElementById('input-pax').value) || window.recetaActual.rendimiento_base;
  window.renderizarBloquesVisor(paxGlobal);
};

window.renderizarBloquesVisor = (paxDeseado) => {
  const contenedor = document.getElementById('contenedor-bloques-visor');
  contenedor.innerHTML = '';

  const rendGlobal = parseFloat(window.recetaActual.rendimiento_base) || 1;
  const factorGlobal = paxDeseado / rendGlobal;

  (window.recetaActual.bloques || []).forEach((bloque, index) => {
    const rendBloqueOriginal = parseFloat(bloque.rendimiento) || 1;
    let rendCalculado = rendBloqueOriginal * factorGlobal;
    if (window.rendimientosDeseados[index] !== undefined) {
      rendCalculado = window.rendimientosDeseados[index];
    }

    const factorBloque = rendCalculado / rendBloqueOriginal;
    const rendInputVal = Number(rendCalculado.toFixed(3));
    const rendFormat = window.formatearCantidadInteligente(rendCalculado, bloque.unidad);

    let sumaTotal = 0;
    let liq = 0;
    let sol = 0;

    let tablaIng = (bloque.ingredientes || []).map(ing => {
      const u = (ing.unidad || '').trim().toLowerCase();
      const c = (parseFloat(ing.cantidad) || 0) * factorBloque;
      if (u === 'kg' || u === 'l') sumaTotal += c * 1000;
      else sumaTotal += c;

      if (u === 'ml' || u === 'l') liq++;
      else if (u === 'gr' || u === 'g' || u === 'kg') sol++;

      const fmt = window.formatearCantidadInteligente(c, ing.unidad);
      return `<tr class="border-b border-zinc-100 break-inside-avoid"><td class="py-1 text-zinc-900 tabular-nums font-semibold text-xs w-[35%] align-top">${fmt.cantidad} <span class="text-[9px] text-zinc-400 font-normal uppercase">${fmt.unidad}</span></td><td class="py-1 text-zinc-700 uppercase tracking-wide text-[10px] font-semibold w-[65%] align-top">${ing.nombre}</td></tr>`;
    }).join('');

    const totFmt = window.formatearCantidadInteligente(sumaTotal, (liq > sol) ? 'ml' : 'gr');
    tablaIng += `<tr class="border-t-2 border-zinc-300 bg-zinc-50/50 break-inside-avoid"><td class="py-1.5 text-rose-900 tabular-nums font-bold text-xs w-[35%] align-top">${totFmt.cantidad} <span class="text-[9px] text-rose-900/60 uppercase">${totFmt.unidad}</span></td><td class="py-1.5 text-zinc-900 uppercase tracking-widest text-[9px] font-black w-[65%] align-top">PESO ESTIMADO</td></tr>`;

    contenedor.innerHTML += `
      <div class="mb-5 break-inside-avoid border border-zinc-200 bg-white rounded-sm overflow-hidden">
        <div class="flex flex-wrap justify-between items-center bg-zinc-50 border-b border-zinc-200 px-4 py-2.5 gap-2">
          <h3 class="text-zinc-900 text-[11px] font-black uppercase tracking-widest flex-1">${bloque.nombre}</h3>
          
          <div class="ocultar-en-pdf flex items-center gap-2 bg-white px-2.5 py-1 rounded-sm border border-zinc-300 shadow-sm">
            <label class="text-[9px] uppercase tracking-widest text-rose-900 font-bold">Preparar:</label>
            <input type="number" value="${rendInputVal}" step="any" onchange="modificarRendimientoBloque(${index}, this.value)" class="w-16 p-0.5 text-xs text-center border-b-2 border-zinc-200 font-black tabular-nums text-zinc-800 outline-none focus:border-rose-900 bg-transparent">
            <span class="text-[9px] uppercase tracking-widest text-zinc-500 font-bold">${window.sanitizarUnidad(bloque.unidad)}</span>
          </div>

          <div class="solo-pdf hidden text-[10px] font-black text-rose-900 uppercase tracking-widest">
            Rendimiento: ${rendFormat.cantidad} ${rendFormat.unidad}
          </div>
        </div>

        <div class="bloque-cols-pdf flex flex-col md:flex-row p-4 gap-5">
          <div class="col-ing-pdf md:w-[46%]">
            <table class="w-full text-left table-fixed"><tbody>${tablaIng}</tbody></table>
          </div>
          <div class="col-proc-pdf md:w-[54%] bg-zinc-50/70 p-3.5 rounded-sm border border-zinc-200 text-[11px] text-zinc-700 whitespace-pre-wrap leading-relaxed">${bloque.procedimiento || ''}</div>
        </div>
      </div>`;
  });
};

window.descargarPDF = () => {
  if (!window.recetaActual) return alert("Selecciona una receta.");
  const tituloOriginal = document.title;
  document.title = window.recetaActual.nombre.replace(/\s+/g, '_');
  window.print();
  setTimeout(() => {
    document.title = tituloOriginal;
  }, 1000);
};
