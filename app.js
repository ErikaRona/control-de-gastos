// app.js - Control de Gastos (JS puro, funcional, sin promesas)
// Requisitos clave cumplidos:
// - Arrow functions en todo el código
// - Programación funcional (sin clases, sin mutaciones del estado: usamos nuevos arrays/objetos)
// - SweetAlert v1 (callbacks)
// - Bootstrap para diseño
// - localStorage para persistencia
// - 10 innovaciones avanzadas: filtros, búsqueda, orden, estadísticas, gráfico CSS/JS, validación avanzada, colores por categoría, modo claro/oscuro, exportación JSON, confirmación antes de eliminar

// ==============================
// Utilidades y constantes puras
// ==============================

const LS_KEY = "gastos";
const LS_THEME_KEY = "theme";

const categorias = [
  { id: "alimentacion", label: "Alimentación", colorVar: "--cat-alimentacion" },
  { id: "transporte", label: "Transporte", colorVar: "--cat-transporte" },
  { id: "entretenimiento", label: "Entretenimiento", colorVar: "--cat-entretenimiento" },
  { id: "salud", label: "Salud", colorVar: "--cat-salud" },
  { id: "educacion", label: "Educación", colorVar: "--cat-educacion" },
  { id: "servicios", label: "Servicios", colorVar: "--cat-servicios" },
  { id: "otros", label: "Otros", colorVar: "--cat-otros" }
];

const getCategoria = id => categorias.find(c => c.id === id);
const getCSSVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const toCurrency = n => Number(n || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
const by = (sel) => document.querySelector(sel);
const all = (sel) => Array.prototype.slice.call(document.querySelectorAll(sel));
const clone = v => JSON.parse(JSON.stringify(v));
const nowISODate = () => new Date().toISOString().slice(0,10);
const isFutureDate = (iso) => new Date(iso) > new Date(nowISODate());

// Estado inmutable (reemplazado en cada cambio)
let state = {
  gastos: [],
  filtroCategoria: "",
  busqueda: "",
  ordenar: "fecha-desc",
  editingId: null,
  theme: "light",
  presupuesto: 0,
  warnedOverBudget: false
};

// ==============================
// Persistencia localStorage
// ==============================

const loadLS = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (_) { return fallback; }
};

const saveLS = (key, value) => {
  // sin mutación: guardar serialización directa
  localStorage.setItem(key, JSON.stringify(value));
};

// ==============================
// Validaciones (puras)
// ==============================

const validateNombre = nombre => typeof nombre === "string" && nombre.trim().length >= 3;
const validateCantidad = cantidad => typeof cantidad === "number" && isFinite(cantidad) && cantidad > 0;
const validateCategoria = categoria => !!getCategoria(categoria);
const validateFecha = fecha => /\d{4}-\d{2}-\d{2}/.test(fecha) && !isNaN(new Date(fecha).getTime()) && !isFutureDate(fecha);
const validateDescripcion = d => (d || "").length <= 200;

const validateGasto = g => {
  const errores = [];
  if (!validateNombre(g.nombre)) errores.push("El nombre debe tener al menos 3 caracteres.");
  if (!validateCantidad(g.cantidad)) errores.push("La cantidad debe ser un número mayor a 0.");
  if (!validateCategoria(g.categoria)) errores.push("Selecciona una categoría válida.");
  if (!validateFecha(g.fecha)) errores.push("La fecha es inválida o no puede ser futura.");
  if (!validateDescripcion(g.descripcion)) errores.push("La descripción no debe exceder 200 caracteres.");
  return { ok: errores.length === 0, errores };
};

// ==============================
// Transformaciones puras
// ==============================

const newId = () => "g_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

const addGasto = (gastos, gasto) => gastos.concat([{ ...gasto, id: newId() }]);
const updateGasto = (gastos, gasto) => gastos.map(x => x.id === gasto.id ? { ...gasto } : x);
const removeGasto = (gastos, id) => gastos.filter(x => x.id !== id);

const sorters = {
  "fecha-desc": (a, b) => new Date(b.fecha) - new Date(a.fecha),
  "fecha-asc": (a, b) => new Date(a.fecha) - new Date(b.fecha),
  "cantidad-desc": (a, b) => b.cantidad - a.cantidad,
  "cantidad-asc": (a, b) => a.cantidad - b.cantidad,
  "nombre-asc": (a, b) => a.nombre.localeCompare(b.nombre, undefined, { sensitivity: "base" }),
  "nombre-desc": (a, b) => b.nombre.localeCompare(a.nombre, undefined, { sensitivity: "base" })
};

const applyFilters = (gastos, { filtroCategoria, busqueda, ordenar }) => {
  const q = (busqueda || "").trim().toLowerCase();
  const filtered = gastos.filter(g => (
    (!filtroCategoria || g.categoria === filtroCategoria) &&
    (!q || g.nombre.toLowerCase().includes(q))
  ));
  const sorted = filtered.slice().sort(sorters[ordenar] || sorters["fecha-desc"]);
  return sorted;
};

const computeStats = gastos => {
  if (gastos.length === 0) return { total: 0, count: 0, max: 0, min: 0 };
  const cantidades = gastos.map(g => g.cantidad);
  const total = cantidades.reduce((acc, n) => acc + n, 0);
  const max = Math.max.apply(null, cantidades);
  const min = Math.min.apply(null, cantidades);
  return { total, count: gastos.length, max, min };
};

const sumByCategoria = gastos => categorias.reduce((acc, c) => {
  const s = gastos.filter(g => g.categoria === c.id).reduce((a, g) => a + g.cantidad, 0);
  return acc.concat([{ id: c.id, label: c.label, total: s, color: getCSSVar(c.colorVar) }]);
}, []);

// ==============================
// Selección de elementos DOM
// ==============================

const el = {
  form: by("#gastoForm"),
  formTitle: by("#formTitle"),
  btnSubmit: by("#btnSubmit"),
  btnText: by("#btnText"),
  btnCancelar: by("#btnCancelar"),
  nombre: by("#nombre"),
  cantidad: by("#cantidad"),
  categoria: by("#categoria"),
  fecha: by("#fecha"),
  descripcion: by("#descripcion"),
  filtroCategoria: by("#filtroCategoria"),
  busqueda: by("#busqueda"),
  ordenar: by("#ordenar"),
  tablaBody: by("#listaGastos"),
  totalGastado: by("#totalGastado"),
  totalGastos: by("#totalGastos"),
  mayorGasto: by("#mayorGasto"),
  menorGasto: by("#menorGasto"),
  chart: by("#chartContainer"),
  themeToggle: by("#themeToggle"),
  btnExportar: by("#btnExportar"),
  presupuesto: by("#presupuesto"),
  restanteValor: by("#restanteValor"),
  budgetPercent: by("#budgetPercent"),
  budgetProgressBar: by("#budgetProgressBar")
};

// ==============================
// Renderizado UI (sin mutaciones)
// ==============================

const categoriaBadge = id => {
  const cat = getCategoria(id);
  const cls = `cat-${id}`;
  return `<span class="badge-cat ${cls}"><span class="badge-dot"></span>${cat ? cat.label : id}</span>`;
};

const renderTabla = (gastos) => {
  if (gastos.length === 0) {
    el.tablaBody.innerHTML = `
      <tr>
        <td colspan="5" class="text-center text-muted py-5">
          <i class="bi bi-inbox" style="font-size: 3rem;"></i>
          <p class="mt-2">No hay gastos registrados</p>
        </td>
      </tr>`;
    return;
  }

  const rows = gastos.map(g => {
    const cat = getCategoria(g.categoria);
    const amount = toCurrency(g.cantidad);
    const color = getCSSVar(cat ? cat.colorVar : "--primary");
    return `
      <tr>
        <td>${g.fecha}</td>
        <td>
          <div class="fw-semibold">${g.nombre}</div>
          ${g.descripcion ? `<div class="text-muted small">${g.descripcion}</div>` : ""}
        </td>
        <td>${categoriaBadge(g.categoria)}</td>
        <td style="color:${color}; font-weight:700;">${amount}</td>
        <td>
          <button class="action-btn me-2" title="Editar" data-action="edit" data-id="${g.id}"><i class="bi bi-pencil-square"></i></button>
          <button class="action-btn" title="Eliminar" data-action="delete" data-id="${g.id}"><i class="bi bi-trash"></i></button>
        </td>
      </tr>`;
  }).join("");

  el.tablaBody.innerHTML = rows;
};

const renderStats = (gastos) => {
  const s = computeStats(gastos);
  el.totalGastado.textContent = toCurrency(s.total);
  el.totalGastos.textContent = String(s.count);
  el.mayorGasto.textContent = toCurrency(s.max || 0);
  el.menorGasto.textContent = toCurrency(s.min || 0);
};

const renderChart = (gastos) => {
  const sums = sumByCategoria(gastos);
  const max = Math.max.apply(null, sums.map(s => s.total));

  if (!(max > 0)) {
    el.chart.innerHTML = `
      <div class="w-100 text-center text-muted py-4" style="grid-column: 1/-1;">
        <i class="bi bi-bar-chart" style="font-size:1.5rem;"></i>
        <div>Sin datos para graficar</div>
      </div>`;
    return;
  }

  const bars = sums.map(s => {
    const pct = Math.round((s.total / max) * 100);
    const c = s.color || getCSSVar("--primary");
    return `
      <div class="chart-bar">
        <div class="bar" style="--h:${pct}%; --c:${c}"></div>
        <div class="label">${s.label}<br><strong>${toCurrency(s.total)}</strong></div>
      </div>`;
  }).join("");
  el.chart.innerHTML = bars;
};

const renderAll = (state) => {
  const visibles = applyFilters(state.gastos, state);
  renderTabla(visibles);
  renderStats(visibles);
  renderChart(state.gastos);
  renderBudget(state);
  maybeWarnOverBudget(state);
};

// ==============================
// Presupuesto (dinero gestionado)
// ==============================

const LS_BUDGET_KEY = "presupuesto";

const renderBudget = (state) => {
  const total = computeStats(state.gastos).total;
  const presupuestoNum = Number(state.presupuesto) || 0;
  const restanteRaw = presupuestoNum - total;
  const restante = Math.max(0, restanteRaw);
  if (el.presupuesto) el.presupuesto.value = String(state.presupuesto || 0);
  if (el.restanteValor) {
    el.restanteValor.textContent = toCurrency(restanteRaw);
    const isNegative = restanteRaw < 0;
    el.restanteValor.classList.toggle("restante-negativo", isNegative);
  }
  // Progreso e indicador porcentual
  const percent = presupuestoNum > 0 ? Math.min(100, Math.max(0, Math.round((total / presupuestoNum) * 100))) : 0;
  if (el.budgetPercent) el.budgetPercent.textContent = `${percent}%`;
  if (el.budgetProgressBar) {
    el.budgetProgressBar.style.width = `${percent}%`;
    el.budgetProgressBar.setAttribute('aria-valuenow', String(percent));
    // color según estado
    const over = presupuestoNum > 0 && total > presupuestoNum;
    el.budgetProgressBar.classList.toggle('bg-success', !over);
    el.budgetProgressBar.classList.toggle('bg-danger', over);
  }
};

const maybeWarnOverBudget = (stateNow) => {
  const total = computeStats(stateNow.gastos).total;
  const over = (Number(stateNow.presupuesto) || 0) > 0 && total > Number(stateNow.presupuesto);
  if (over && !stateNow.warnedOverBudget) {
    // Advertencia con SweetAlert v1 sin promesas
    swal({
      title: "Te estás pasando del dinero gestionado",
      text: `Total: ${toCurrency(total)}  •  Presupuesto: ${toCurrency(Number(stateNow.presupuesto))}`,
      type: "warning",
      confirmButtonText: "Entendido",
      confirmButtonColor: "#f59f00"
    }, () => {
      // marcar como advertido para no spamear
      state = { ...state, warnedOverBudget: true };
    });
  }
  if (!over && stateNow.warnedOverBudget) {
    // si ya no está excedido, resetear bandera
    state = { ...state, warnedOverBudget: false };
  }
};

// ==============================
// Formularios y eventos (sin clases)
// ==============================

const resetForm = () => {
  el.form.reset();
  el.descripcion.value = "";
  el.fecha.value = nowISODate();
  el.btnText.textContent = "Agregar Gasto";
  el.formTitle.textContent = "Nuevo Gasto";
  el.btnCancelar.classList.add("d-none");
  state = { ...state, editingId: null };
  // limpiar validaciones visuales
  [el.nombre, el.cantidad, el.categoria, el.fecha].forEach(inp => {
    inp.classList.remove("is-valid");
    inp.classList.remove("is-invalid");
  });
};

const currentFormData = () => ({
  id: state.editingId,
  nombre: (el.nombre.value || "").trim(),
  cantidad: Number((el.cantidad.value || "0").replace(",", ".")),
  categoria: el.categoria.value,
  fecha: el.fecha.value,
  descripcion: (el.descripcion.value || "").trim()
});

const showErrors = errores => {
  swal({
    title: "Validación",
    text: errores.join("\n"),
    type: "error",
    confirmButtonColor: "#dc3545",
    confirmButtonText: "Entendido"
  });
};

const markValidity = (cond, el) => {
  if (cond) { el.classList.add("is-valid"); el.classList.remove("is-invalid"); }
  else { el.classList.remove("is-valid"); el.classList.add("is-invalid"); }
};

const validateLive = () => {
  const d = currentFormData();
  markValidity(validateNombre(d.nombre), el.nombre);
  markValidity(validateCantidad(d.cantidad), el.cantidad);
  markValidity(validateCategoria(d.categoria), el.categoria);
  markValidity(validateFecha(d.fecha), el.fecha);
};

const onSubmit = e => {
  e.preventDefault();
  const draft = currentFormData();
  const { ok, errores } = validateGasto(draft);
  validateLive();
  if (!ok) return showErrors(errores);

  const isEdit = !!state.editingId;
  const gastoFinal = isEdit ? { ...draft, id: state.editingId } : { ...draft };
  const nuevosGastos = isEdit
    ? updateGasto(state.gastos, gastoFinal)
    : addGasto(state.gastos, gastoFinal);

  state = { ...state, gastos: nuevosGastos, editingId: null };
  saveLS(LS_KEY, state.gastos);
  renderAll(state);
  resetForm();

  swal({
    title: isEdit ? "Gasto actualizado" : "Gasto agregado",
    text: "La operación se realizó con éxito.",
    type: "success",
    timer: 1200,
    showConfirmButton: false
  });
};

const onCancelar = () => resetForm();

const onTableClick = e => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.getAttribute("data-action");
  const id = btn.getAttribute("data-id");
  const g = state.gastos.find(x => x.id === id);
  if (!g) return;

  if (action === "edit") {
    el.nombre.value = g.nombre;
    el.cantidad.value = String(g.cantidad);
    el.categoria.value = g.categoria;
    el.fecha.value = g.fecha;
    el.descripcion.value = g.descripcion || "";
    el.btnText.textContent = "Guardar Cambios";
    el.formTitle.textContent = "Editar Gasto";
    el.btnCancelar.classList.remove("d-none");
    state = { ...state, editingId: id };
    validateLive();
  }

  if (action === "delete") {
    // Confirmación con SweetAlert v1 (callback, sin promesas)
    swal({
      title: "¿Eliminar gasto?",
      text: `${g.nombre} - ${toCurrency(g.cantidad)}`,
      type: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#6c757d",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar"
    }, isConfirm => {
      if (isConfirm) {
        const nuevos = removeGasto(state.gastos, id);
        state = { ...state, gastos: nuevos };
        saveLS(LS_KEY, state.gastos);
        renderAll(state);
        swal({ title: "Eliminado", text: "El gasto fue eliminado.", type: "success", timer: 1000, showConfirmButton: false });
      }
    });
  }
};

// Filtros, búsqueda, orden
const onFiltroCategoria = e => { state = { ...state, filtroCategoria: e.target.value }; renderAll(state); };
const onBusqueda = e => { state = { ...state, busqueda: e.target.value }; renderAll(state); };
const onOrdenar = e => { state = { ...state, ordenar: e.target.value }; renderAll(state); };

// Exportación CSV
const toCSVField = v => {
  const s = (v ?? "").toString();
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
};

const onExportar = () => {
  const headers = ["id","nombre","cantidad","categoria","fecha","descripcion"];
  const lines = [headers.join(",")].concat(
    state.gastos.map(g => [g.id, g.nombre, g.cantidad, g.categoria, g.fecha, g.descripcion || ""].map(toCSVField).join(","))
  );
  const csv = lines.join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `gastos_${Date.now()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

// Tema claro/oscuro
const applyTheme = theme => {
  document.documentElement.setAttribute("data-theme", theme);
  const icon = theme === "dark" ? "bi-sun-fill" : "bi-moon-fill";
  el.themeToggle.innerHTML = `<i class="bi ${icon}"></i>`;
};

const toggleTheme = () => {
  const next = state.theme === "dark" ? "light" : "dark";
  state = { ...state, theme: next };
  saveLS(LS_THEME_KEY, next);
  applyTheme(next);
};

// ==============================
// Inicialización
// ==============================

const init = () => {
  // Cargar estado de LS
  const gastosLS = loadLS(LS_KEY, []);
  const themeLS = loadLS(LS_THEME_KEY, "light");
  const budgetLS = loadLS(LS_BUDGET_KEY, 0);
  state = { ...state, gastos: Array.isArray(gastosLS) ? gastosLS : [], theme: themeLS, presupuesto: Number(budgetLS) || 0 };

  // Setear fecha por defecto
  el.fecha.value = nowISODate();

  // Aplicar tema
  applyTheme(state.theme);

  // Listeners
  el.form.addEventListener("submit", onSubmit);
  el.btnCancelar.addEventListener("click", onCancelar);
  el.tablaBody.addEventListener("click", onTableClick);
  el.filtroCategoria.addEventListener("input", onFiltroCategoria);
  el.busqueda.addEventListener("input", onBusqueda);
  el.ordenar.addEventListener("input", onOrdenar);
  el.themeToggle.addEventListener("click", toggleTheme);
  el.btnExportar.addEventListener("click", onExportar);
  if (el.presupuesto) {
    el.presupuesto.addEventListener("input", e => {
      const val = Math.max(0, Number((e.target.value || "0").replace(",", ".")) || 0);
      state = { ...state, presupuesto: val };
      saveLS(LS_BUDGET_KEY, val);
      renderBudget(state);
      maybeWarnOverBudget(state);
    });
  }
  [el.nombre, el.cantidad, el.categoria, el.fecha].forEach(inp => inp.addEventListener("input", validateLive));

  // Primer render
  renderAll(state);
};

// Ejecutar init cuando DOM esté listo sin usar promesas/async
document.addEventListener("DOMContentLoaded", () => init());
