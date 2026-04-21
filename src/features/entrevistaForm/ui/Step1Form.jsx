import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { entrevistaStorage } from "../../../shared/lib/entrevistaStorage";
import {
  createEntrevistaStep1,
  getEntrevista,
  updateEntrevistaStep1,
} from "../../../services/api";

const API = import.meta.env.VITE_API_URL ?? "/api";

const FormWrapper = ({ children }) => (
  <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8 flex justify-center items-start">
    <div className="w-full max-w-4xl bg-white rounded-3xl shadow-xl overflow-hidden border border-slate-100">
      {children}
    </div>
  </div>
);

const FormFooter = ({ nextLabel, loading }) => (
  <div className="flex items-center justify-end pt-10 border-t border-slate-200">
    <button
      type="submit"
      disabled={loading}
      className="px-12 py-3 rounded-xl font-bold text-white shadow-lg hover:shadow-xl transform active:scale-95 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
      style={{ background: "#51626f", boxShadow: "0 4px 14px rgba(81,98,111,.4)" }}
    >
      {loading ? "Guardando..." : `${nextLabel} →`}
    </button>
  </div>
);

const P      = "#51626f";
const FOCUS  = `focus:border-[#51626f] focus:ring-2 focus:ring-[#51626f]/10`;
const INPUT  = `w-full px-4 py-3 rounded-lg border border-slate-300 outline-none transition-all ${FOCUS}`;
const SELECT = `${INPUT} bg-white appearance-none`;

const NIVEL_OPS = [
  "primaria","bachillerato","bachiller_tecnico","Técnico",
  "universitario","licenciatura","maestria","ingenieria","doctorado","otros","ninguno",
];
const NIVEL_LABELS = {
  primaria: "Educación primaria", bachillerato: "Bachillerato",
  bachiller_tecnico: "Bachiller Técnico", Técnico: "Técnico",
  universitario: "Universitario", licenciatura: "Licenciatura",
  maestria: "Maestría", ingenieria: "Ingeniería", doctorado: "Doctorado",
  otros: "Otros", ninguno: "Ninguno / No aplica",
};
const NIVEL_CON_TIPO = ["licenciatura","maestria","ingenieria","doctorado","otros","Técnico","bachiller_tecnico"];

function getResultadoPrincipal(item) {
  return (
    item.label ||
    item.primaryText ||
    item.displayName ||
    item.nombre_mostrar ||
    item.nombreCompleto ||
    item.entrevistado ||
    item.title ||
    item.text ||
    `${item.estudiante?.nombres ?? ""} ${item.estudiante?.apellidos ?? ""}`.trim() ||
    "Sin nombre"
  );
}

function getResultadoSecundario(item) {
  return (
    item.fecha ||
    item.fecha_formateada ||
    item.fecha_registro ||
    item.secondaryText ||
    item.subtitle ||
    ""
  );
}

function getResultadoId(item) {
  return item?.entrevistaId || item?.id || "";
}

function buildBackendPath(path, apiBase) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/api/")) return path;
  if (path.startsWith("/")) return `${apiBase}${path}`;
  return `${apiBase}/${path}`;
}

function getResultadoUrl(item, apiBase) {
  const entrevistaId = getResultadoId(item);
  const fromEditActions = item?.acciones?.editar;
  const fromEditItem = item?.editarUrl;
  const fromActions = item?.acciones?.ver;
  const fromItem = item?.verUrl;
  const fallback = `${apiBase}/entrevistas/${entrevistaId}`;
  const shouldUseEditUrl =
    item?.modo === "editar"
    || item?.es_edicion === true
    || (item?.solo_lectura === false
      && item?.estado_formulario !== "GUARDADO"
      && item?.estado_formulario !== "FINALIZADO");
  const target = shouldUseEditUrl
    ? fromEditActions || fromEditItem || fromActions || fromItem || fallback
    : fromActions || fromItem || fromEditActions || fromEditItem || fallback;
  return buildBackendPath(target, apiBase);
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function mergeSections(...sources) {
  return sources.reduce((acc, source) => {
    if (isPlainObject(source)) Object.assign(acc, source);
    return acc;
  }, {});
}

function collectSectionAliases(payload, keys) {
  const nestedSources = [
    payload,
    payload?.formData,
    payload?.data,
    payload?.entrevista,
    payload?.steps,
    payload?.pages,
    payload?.formData?.steps,
    payload?.formData?.pages,
    payload?.data?.steps,
    payload?.data?.pages,
    payload?.entrevista?.steps,
    payload?.entrevista?.pages,
  ];

  return nestedSources.flatMap((source) => keys.map((key) => source?.[key]));
}

function pickArray(...values) {
  return values.find(Array.isArray) || [];
}

function pickFirstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null);
}

function toSiNo(value, defaultValue = "") {
  if (value === "Si" || value === "No") return value;
  if (value === "Sí") return "Si";
  if (typeof value === "boolean") return value ? "Si" : "No";
  return defaultValue;
}

function getLocalDateInputValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const localDate = new Date(now.getTime() - offset * 60 * 1000);
  return localDate.toISOString().split('T')[0];
}

function createEmptyInterviewState() {
  return {
    form_mode: "create",
    modo: "",
    solo_lectura: false,
    solo_lectura_por_estado: false,
    isViewMode: false,
    isEditMode: false,
    entrevistados: [{ id: Date.now(), nombre: "", parentesco: "", parentesco_otro: "" }],
  };
}

function useNivelAcademico(init = {}) {
  const [nivel,    setNivel]    = useState(init.nivel    || "");
  const [duracion, setDuracion] = useState(init.duracion || "");
  const [tipo,     setTipo]     = useState(init.tipo     || "");
  const [showDur,  setShowDur]  = useState(!!init.nivel && init.nivel !== "ninguno");
  const [showTipo, setShowTipo] = useState(NIVEL_CON_TIPO.includes(init.nivel));

  const onChange = (v) => {
    setNivel(v);
    setShowDur(v && v !== "ninguno");
    setShowTipo(NIVEL_CON_TIPO.includes(v));
    if (!NIVEL_CON_TIPO.includes(v)) setTipo("");
  };
  return { nivel, setNivel, duracion, setDuracion, tipo, setTipo, showDur, showTipo, onChange };
}

const NivelSelect = ({ hook, onClearErrors }) => (
  <div>
    <select
      value={hook.nivel}
      onChange={e => { hook.onChange(e.target.value); onClearErrors(); }}
      className={SELECT}
    >
      <option value="">Seleccione</option>
      {NIVEL_OPS.map(v => <option key={v} value={v}>{NIVEL_LABELS[v]}</option>)}
    </select>
    {hook.showDur && (
      <div className="mt-4">
        <label className="block text-sm font-medium text-slate-700 mb-2">Estado de estudios</label>
        <select
          value={hook.duracion}
          onChange={e => { hook.setDuracion(e.target.value); onClearErrors(); }}
          className={SELECT}
        >
          <option value="">Seleccione estado</option>
          <option value="completado">Completado</option>
          <option value="en_proceso">En proceso</option>
          <option value="incompleto">Incompleto</option>
        </select>
      </div>
    )}
    {hook.showTipo && (
      <div className="mt-4">
        <label className="block text-sm font-medium text-slate-700 mb-2">Especifique el tipo</label>
        <input
          value={hook.tipo}
          onChange={e => { hook.setTipo(e.target.value); onClearErrors(); }}
          placeholder="Ej: en Derecho"
          className={INPUT}
          type="text"
        />
      </div>
    )}
  </div>
);

export default function Step1Form() {
  const navigate = useNavigate();
  const { id: routeEntrevistaId } = useParams();
  const routeMode = routeEntrevistaId ? "lectura" : null;

  const [saved, setSaved]           = useState(() => entrevistaStorage.get());
  
  // Solo fecha (YYYY-MM-DD) - sin hora
  const [currentDate, setCurrentDate] = useState("");
  
  const [query,       setQuery]       = useState("");
  const [resultados,  setResultados]  = useState([]);
  const [buscando,    setBuscando]    = useState(false);
  const [errores,     setErrores]     = useState([]);
  const [loading,     setLoading]     = useState(false);
  const [errorApi,    setErrorApi]    = useState("");
  const uiMode = saved.ui_mode || entrevistaStorage.getUiMode(saved);
  const formMode = uiMode.mode;
  const isViewMode = uiMode.isViewMode;
  const modoLectura = uiMode.isReadOnly;

  const [entrevistados, setEntrevistados] = useState(() => {
    if (saved.entrevistados) return saved.entrevistados.map(e => ({ ...e, id: e.id || Date.now() }));
    if (saved.entrevistado)  return [{ id: Date.now(), nombre: saved.entrevistado, parentesco: saved.parentesco || "", parentesco_otro: saved.parentesco_otro || "" }];
    return [{ id: Date.now(), nombre: "", parentesco: "", parentesco_otro: "" }];
  });

  const [mostrarTutorFields, setMostrarTutorFields] = useState(
    saved.entrevistados?.some(e => e.parentesco === "tutor") || saved.parentesco === "tutor" || false
  );

  const madre = useNivelAcademico({ nivel: saved.nivel_madre, duracion: saved.duracion_madre, tipo: saved.tipo_madre });
  const padre = useNivelAcademico({ nivel: saved.nivel_padre, duracion: saved.duracion_padre, tipo: saved.tipo_padre });
  const tutor = useNivelAcademico({ nivel: saved.nivel_tutor, duracion: saved.duracion_tutor, tipo: saved.tipo_tutor });

  const [vinculacion,            setVinculacion]           = useState(saved.vinculacion || "");
  const [especificarVinculacion, setEspecificarVinculacion] = useState(saved.especificar_vinculacion || "");

  const clearErrors = () => { if (errores.length) setErrores([]); setErrorApi(""); };
  const handleSavedFieldChange = (field, value) => {
    setSaved(prev => ({ ...prev, [field]: value }));
    clearErrors();
  };

  // Solo fecha (sin hora)
  useEffect(() => {
    const fechaSolo = getLocalDateInputValue();
    setCurrentDate(fechaSolo);
  }, []);

  useEffect(() => {
    setMostrarTutorFields(entrevistados.some(e => e.parentesco === "tutor"));
  }, [entrevistados]);

  const handleVinculacionToggle = (valor) => {
    if (modoLectura) return;
    setVinculacion(v => v === valor ? "" : valor);
    if (valor !== vinculacion) setEspecificarVinculacion("");
    clearErrors();
  };

  // ── BUSCADOR CON FILTRO DE SEGURIDAD (TOKEN) ─────────────────────────
  useEffect(() => {
    // Si la consulta está vacía, limpiamos resultados
    if (!query.trim()) { 
      setResultados([]); 
      return; 
    }

    const controller = new AbortController();
    const token = localStorage.getItem("token"); // Extraemos el token para la petición

    const delay = setTimeout(async () => {
      setBuscando(true);
      try {
        const res = await fetch(`${API}/entrevistas/buscar?query=${encodeURIComponent(query.trim())}`, { 
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}` // <--- Token inyectado
          }
        });

        // Si el backend responde 401, la sesión no es válida
        if (res.status === 401) {
          localStorage.clear();
          navigate("/login");
          return;
        }

        if (!res.ok) throw new Error("Error en la búsqueda");

        const data = await res.json();
        setResultados(Array.isArray(data) ? data : []);
      } catch (err) {
        // No mostramos error si la petición fue abortada por el usuario al escribir rápido
        if (err.name !== "AbortError") {
          setResultados([]);
          console.error("Error buscando:", err);
        }
      } finally {
        setBuscando(false);
      }
    }, 350); // Debounce de 350ms para no saturar el servidor

    return () => { 
      clearTimeout(delay); 
      controller.abort(); 
    };
  }, [query, navigate]);


  // ── RESETEAR ESTADOS DEL FORMULARIO ──────────────────────────────────
  const resetEstados = (data = createEmptyInterviewState()) => {
    const nextData = data && Object.keys(data).length > 0 ? data : createEmptyInterviewState();
    setEntrevistados(
      nextData.entrevistados && nextData.entrevistados.length > 0
        ? nextData.entrevistados.map(e => ({ ...e, id: e.id || Date.now() + Math.random() }))
        : nextData.entrevistado
        ? [{ id: Date.now(), nombre: nextData.entrevistado, parentesco: nextData.parentesco || "", parentesco_otro: nextData.parentesco_otro || "" }]
        : [{ id: Date.now(), nombre: "", parentesco: "", parentesco_otro: "" }]
    );
    setVinculacion(nextData.vinculacion || "");
    setEspecificarVinculacion(nextData.especificar_vinculacion || "");
    setSaved(nextData);
  };

  const resetFormState = () => {
    const emptyState = createEmptyInterviewState();
    resetEstados(emptyState);
    setMostrarTutorFields(false);
    madre.onChange("");
    madre.setDuracion("");
    madre.setTipo("");
    padre.onChange("");
    padre.setDuracion("");
    padre.setTipo("");
    tutor.onChange("");
    tutor.setDuracion("");
    tutor.setTipo("");
    setQuery("");
    setResultados([]);
    setBuscando(false);
    setErrores([]);
    setErrorApi("");
    return emptyState;
  };

  const handleCloseView = () => {
    entrevistaStorage.clearAll();
    resetFormState();
    navigate("/", { replace: true });
  };

  const handleCreateNew = () => {
    entrevistaStorage.clearAll();
    resetFormState();
    navigate("/", { replace: true });
  };

  const handleView = (itemOrId) => {
    const entrevistaId = typeof itemOrId === "object" ? getResultadoId(itemOrId) : itemOrId;
    if (!entrevistaId) {
      cargarDesdeBackend(itemOrId);
      return;
    }

    navigate(`/entrevistas/${entrevistaId}`);
  };


  // ── CARGAR ENTREVISTA EXISTENTE DESDE EL BACKEND ─────────────────────
  const cargarDesdeBackend = async (itemOrId) => {
    const token = localStorage.getItem("token");
    const entrevistaId = typeof itemOrId === "object" ? getResultadoId(itemOrId) : itemOrId;
    setErrorApi(""); // Limpiamos errores previos

    try {
      let data;
      if (typeof itemOrId === "object") {
        const endpoint = getResultadoUrl(itemOrId, API);
        const res = await fetch(endpoint, {
          headers: {
            "Authorization": `Bearer ${token}`
          }
        });
        if (res.status === 401) {
          localStorage.clear();
          navigate("/login");
          return;
        }
        if (!res.ok) throw new Error("No se pudo obtener la entrevista");
        data = await res.json();
      } else {
        data = await getEntrevista(entrevistaId, token);
      }

      const normalizedForUi = normalizarEntrevista(data);
      const nextStored = entrevistaStorage.set(normalizedForUi);
      localStorage.setItem("entrevista_id", normalizedForUi.entrevistaId || entrevistaId);
      
      // Limpiamos buscador y actualizamos UI
      setQuery(""); 
      setResultados([]);
      resetEstados(nextStored);

    } catch (err) {
      if (err.status === 401) {
        localStorage.clear();
        navigate("/login");
        return;
      }
      console.error("Error cargando entrevista:", err);
      setErrorApi("No se pudo cargar la entrevista seleccionada. Intente de nuevo.");
    }
  };

  const normalizarEntrevista = (payload) => {
    const root = payload?.entrevista || payload?.data || payload || {};
    const step1Aliases = collectSectionAliases(payload, ["step1", "pagina1", "paso1", "paso1Data", "page1", "page1Data", "step1Data"]);
    const step2Aliases = collectSectionAliases(payload, ["step2", "pagina2", "paso2", "paso2Data", "page2", "page2Data", "step2Data"]);
    const step3Aliases = collectSectionAliases(payload, ["step3", "pagina3", "paso3", "paso3Data", "page3", "page3Data", "step3Data"]);
    const step4Aliases = collectSectionAliases(payload, ["step4", "pagina4", "paso4", "paso4Data", "page4", "page4Data", "step4Data"]);
    const flat = mergeSections(
      payload,
      payload?.formData,
      payload?.data,
      payload?.entrevista,
      payload?.steps,
      payload?.pages,
      payload?.formData?.steps,
      payload?.formData?.pages,
      payload?.data?.steps,
      payload?.data?.pages,
      payload?.entrevista?.steps,
      payload?.entrevista?.pages,
      ...step1Aliases,
      ...step2Aliases,
      ...step3Aliases,
      ...step4Aliases
    );

    const estudiante = flat.estudiante || root.estudiante || {};
    const respuestaPrincipal = flat.entrevista_respuesta_principal || root.entrevista_respuesta_principal || {};
    const respuestaExtra = flat.entrevista_respuesta_extra || root.entrevista_respuesta_extra || {};
    const workflowSource = mergeSections(root, payload, flat);
    const participantes = pickArray(
      flat.entrevistados,
      flat.entrevista_participante,
      root.entrevista_participante
    );
    const niveles = pickArray(
      flat.entrevista_nivel_academico_referente,
      root.entrevista_nivel_academico_referente
    );
    const telefonos = pickArray(
      flat.telefonos,
      flat.entrevista_telefono,
      root.entrevista_telefono
    );
    const hermanos = pickArray(
      flat.hermanos,
      flat.entrevista_hermano_exalumno,
      root.entrevista_hermano_exalumno
    );

    const nivelByRol = (rol) => niveles.find((r) => (r.rol || r.tipo) === rol) || {};

    return {
      entrevistaId: flat.entrevistaId || flat.id || root.id || payload?.id,
      modo: flat.modo || payload?.modo || "",
      modo_solicitado: flat.modo_solicitado || payload?.modo_solicitado || "",
      solo_lectura: pickFirstDefined(flat.solo_lectura, payload?.solo_lectura, ...step1Aliases.map((section) => section?.solo_lectura), ...step2Aliases.map((section) => section?.solo_lectura), ...step3Aliases.map((section) => section?.solo_lectura), ...step4Aliases.map((section) => section?.solo_lectura)),
      solo_lectura_por_estado: pickFirstDefined(flat.solo_lectura_por_estado, payload?.solo_lectura_por_estado, ...step1Aliases.map((section) => section?.solo_lectura_por_estado), ...step2Aliases.map((section) => section?.solo_lectura_por_estado), ...step3Aliases.map((section) => section?.solo_lectura_por_estado), ...step4Aliases.map((section) => section?.solo_lectura_por_estado)),
      puede_editar: pickFirstDefined(flat.puede_editar, payload?.puede_editar, ...step1Aliases.map((section) => section?.puede_editar), ...step2Aliases.map((section) => section?.puede_editar), ...step3Aliases.map((section) => section?.puede_editar), ...step4Aliases.map((section) => section?.puede_editar)),
      isEditable: pickFirstDefined(flat.isEditable, payload?.isEditable, ...step1Aliases.map((section) => section?.isEditable), ...step2Aliases.map((section) => section?.isEditable), ...step3Aliases.map((section) => section?.isEditable), ...step4Aliases.map((section) => section?.isEditable)),
      isEditMode: pickFirstDefined(flat.isEditMode, payload?.isEditMode, ...step1Aliases.map((section) => section?.isEditMode), ...step2Aliases.map((section) => section?.isEditMode), ...step3Aliases.map((section) => section?.isEditMode), ...step4Aliases.map((section) => section?.isEditMode)),
      isViewMode: pickFirstDefined(flat.isViewMode, payload?.isViewMode, ...step1Aliases.map((section) => section?.isViewMode), ...step2Aliases.map((section) => section?.isViewMode), ...step3Aliases.map((section) => section?.isViewMode), ...step4Aliases.map((section) => section?.isViewMode)),
      es_edicion: !!(flat.es_edicion ?? payload?.es_edicion),
      es_visualizacion: !!(flat.es_visualizacion ?? payload?.es_visualizacion),
      ui: mergeSections(root?.ui, payload?.ui),
      pagina1: mergeSections(...step1Aliases),
      pagina2: mergeSections(...step2Aliases),
      pagina3: mergeSections(...step3Aliases),
      pagina4: mergeSections(...step4Aliases),
      nombres: flat.nombres || estudiante.nombres || "",
      apellidos: flat.apellidos || estudiante.apellidos || "",
      sexo: flat.sexo || estudiante?.cat_sexo?.codigo || "",
      edad: flat.edad || estudiante.edad || "",
      fecha: flat.fecha || flat.fecha_entrevista || root.fecha_entrevista || "",
      formulario: flat.formulario || root.formulario || "",
      seccion: flat.seccion || root.seccion || "",
      vinculacion: flat.vinculacion || root.cat_vinculacion_institucional?.codigo || "",
      especificar_vinculacion: flat.especificar_vinculacion || root.especificar_vinculacion || "",
      estado_civil: flat.estado_civil || root.cat_estado_civil?.nombre || "",
      entrevistados: participantes.map((p) => ({
        id: p.id,
        nombre: p.nombre || p.entrevistado || "",
        parentesco: p.parentesco || p.cat_parentesco?.codigo || "",
        parentesco_otro: p.parentesco_otro || "",
      })),
      nivel_madre: flat.nivel_madre || nivelByRol("madre")?.cat_nivel_academico?.codigo || "",
      duracion_madre: flat.duracion_madre || nivelByRol("madre")?.cat_estado_estudio?.codigo || "",
      tipo_madre: flat.tipo_madre || nivelByRol("madre")?.tipo_especifico || "",
      nivel_padre: flat.nivel_padre || nivelByRol("padre")?.cat_nivel_academico?.codigo || "",
      duracion_padre: flat.duracion_padre || nivelByRol("padre")?.cat_estado_estudio?.codigo || "",
      tipo_padre: flat.tipo_padre || nivelByRol("padre")?.tipo_especifico || "",
      nivel_tutor: flat.nivel_tutor || nivelByRol("tutor")?.cat_nivel_academico?.codigo || "",
      duracion_tutor: flat.duracion_tutor || nivelByRol("tutor")?.cat_estado_estudio?.codigo || "",
      tipo_tutor: flat.tipo_tutor || nivelByRol("tutor")?.tipo_especifico || "",
      conducta: flat.conducta || respuestaPrincipal.conducta || "",
      inconvenientes: flat.inconvenientes || respuestaPrincipal.inconvenientes || "",
      ayuda_psic: flat.ayuda_psic || toSiNo(respuestaPrincipal.ayuda_psicologica, ""),
      ayuda_psic_detalle: flat.ayuda_psic_detalle || respuestaPrincipal.ayuda_psicologica_detalle || "",
      zona_vivienda: flat.zona_vivienda || respuestaPrincipal.zona_vivienda || "",
      habitos: flat.habitos || respuestaPrincipal.habitos || "",
      actividades_familia: flat.actividades_familia || respuestaPrincipal.actividades_familia || "",
      tiempo_juntos: flat.tiempo_juntos || respuestaPrincipal.tiempo_juntos || "",
      expectativas_centro: flat.expectativas_centro || respuestaPrincipal.expectativas_centro || "",
      agresion_ocurrida: flat.agresion_ocurrida || toSiNo(respuestaPrincipal.agresion_ocurrida, ""),
      agresiones: flat.agresiones || respuestaPrincipal.agresiones || "",
      convivencia: flat.convivencia || respuestaPrincipal.convivencia || "",
      motivos: flat.motivos || respuestaPrincipal.motivos_institucion || "",
      otra_institucion: flat.otra_institucion || toSiNo(respuestaPrincipal.otra_institucion, ""),
      dificultades: flat.dificultades || respuestaPrincipal.dificultades_otra_institucion || "",
      estudiante_descr: flat.estudiante_descr || respuestaPrincipal.descripcion_estudiante || "",
      repetido_curso: flat.repetido_curso || toSiNo(respuestaPrincipal.repitencia_sobreedad, ""),
      repetido: flat.repetido || respuestaPrincipal.repitencia_sobreedad || "",
      alfabetizacion: flat.alfabetizacion || toSiNo(respuestaPrincipal.alfabetizacion, ""),
      alfabetizacion_detalle: flat.alfabetizacion_detalle || respuestaPrincipal.alfabetizacion_detalle || "",
      motivacion: flat.motivacion || respuestaPrincipal.motivacion_estudiante || "",
      ingreso_real: flat.ingreso_real?.toString() || root.ingreso_real?.toString() || "",
      aporte_mensual: flat.aporte_mensual?.toString() || root.aporte_mensual?.toString() || "",
      observaciones: flat.observaciones || root.observaciones || "",
      entrevistador: flat.entrevistador || root.cat_entrevistador?.nombre || "",
      telefonos: telefonos.map((t) => ({
        numero: t.numero || "",
        dueno: t.dueno || t.cat_dueno_telefono?.nombre || "",
      })),
      condicion_salud: flat.condicion_salud || toSiNo(respuestaExtra.condicion_salud, ""),
      condicion_salud_detalle: flat.condicion_salud_detalle || respuestaExtra.condicion_salud_detalle || "",
      medicamento: flat.medicamento || respuestaExtra.medicamento || "",
      medicamento_detalle: flat.medicamento_detalle || respuestaExtra.medicamento_detalle || "",
      supervisor_extraescolar: flat.supervisor_extraescolar || respuestaExtra.supervisor_extraescolar || "",
      supervisor_otro_especifico: flat.supervisor_otro_especifico || respuestaExtra.supervisor_otro_especifico || "",
      padres_fuera: flat.padres_fuera || toSiNo(respuestaExtra.padres_fuera, ""),
      padres_fuera_detalle: flat.padres_fuera_detalle || respuestaExtra.padres_fuera_detalle || "",
      pais_madre: flat.pais_madre || respuestaExtra?.cat_pais_entrevista_respuesta_extra_pais_madre_idTocat_pais?.nombre || "",
      pais_madre_otro: flat.pais_madre_otro || respuestaExtra.pais_madre_otro || "",
      pais_padre: flat.pais_padre || respuestaExtra?.cat_pais_entrevista_respuesta_extra_pais_padre_idTocat_pais?.nombre || "",
      pais_padre_otro: flat.pais_padre_otro || respuestaExtra.pais_padre_otro || "",
      observaciones_padres_fuera: flat.observaciones_padres_fuera || respuestaExtra.observaciones_padres_fuera || "",
      tipo_casa: flat.tipo_casa || respuestaExtra.tipo_casa || "",
      estado_padres: flat.estado_padres || respuestaExtra.estado_padres || "",
      convive_padres: flat.convive_padres || respuestaExtra.convive_padres || "",
      figuras_familiares: flat.figuras_familiares || respuestaExtra.figuras_familiares || "",
      hermanos_exalumnos_si_no: flat.hermanos_exalumnos_si_no || toSiNo(respuestaExtra.hermanos_exalumnos_si_no, ""),
      hermanos: hermanos.map((h) => ({
        nombre: h.nombre || "",
        taller: h.taller || h.cat_taller?.codigo || "",
        anio: h.anio?.toString() || h.anio_graduacion?.toString() || "",
        tipo: h.tipo || h.tipo_parentesco || "hermano",
        otro_especifico: h.otro_especifico || "",
      })),
      valoracion_familia: flat.valoracion_familia?.toString() || respuestaExtra.valoracion_familia?.toString() || "",
      observaciones_internas: flat.observaciones_internas || respuestaExtra.observaciones_internas || "",
      estado_formulario: flat.estado_formulario || workflowSource.estado_formulario || workflowSource.workflow?.estado || "EN_PROCESO",
      workflow: {
        ...entrevistaStorage.normalizeWorkflow(workflowSource).workflow,
        ...(workflowSource.workflow || {}),
      },
      form_mode: entrevistaStorage.normalizeFormMode({
        ...flat,
        ...payload,
        workflow: {
          ...entrevistaStorage.normalizeWorkflow(workflowSource).workflow,
          ...(workflowSource.workflow || {}),
        },
      }),
    };
  };

  useEffect(() => {
    if (!routeEntrevistaId || !routeMode) return;
    cargarDesdeBackend(routeEntrevistaId);
  }, [routeEntrevistaId, routeMode]);

  const handleNombreChange     = (i, v) => { const a = [...entrevistados]; a[i].nombre = v; setEntrevistados(a); clearErrors(); };
  const handleParentescoChange = (i, v) => { const a = [...entrevistados]; a[i].parentesco = v; setEntrevistados(a); clearErrors(); };
  const handleOtroChange       = (i, v) => { const a = [...entrevistados]; a[i].parentesco_otro = v; setEntrevistados(a); clearErrors(); };
  const addEntrevistado    = () => setEntrevistados([...entrevistados, { id: Date.now(), nombre: "", parentesco: "", parentesco_otro: "" }]);
  const removeEntrevistado = (i) => { if (entrevistados.length > 1) setEntrevistados(entrevistados.filter((_, j) => j !== i)); };

  const validar = (form) => {
    const f   = (n) => form.get(n)?.trim() || "";
    const err = [];
    if (!f("formulario")) err.push("Número de formulario");
    if (!f("nombres"))   err.push("Nombre(s) del estudiante");
    if (!f("apellidos")) err.push("Apellido(s) del estudiante");
    if (!f("sexo"))      err.push("Sexo del estudiante");
    if (!f("edad"))      err.push("Edad del estudiante");
    entrevistados.forEach((ent, i) => {
      if (!ent.nombre.trim()) err.push(`Nombre del entrevistado ${i + 1}`);
      if (!ent.parentesco)    err.push(`Parentesco del entrevistado ${i + 1}`);
      if (ent.parentesco === "otro" && !ent.parentesco_otro.trim())
        err.push(`Especifique el parentesco del entrevistado ${i + 1}`);
    });
    if (!madre.nivel) err.push("Nivel académico de la madre");
    if (!padre.nivel) err.push("Nivel académico del padre");
    if (madre.showDur && !madre.duracion) err.push("Estado de estudios de la madre");
    if (padre.showDur && !padre.duracion) err.push("Estado de estudios del padre");
    if (mostrarTutorFields && tutor.showDur && !tutor.duracion) err.push("Estado de estudios del tutor legal");
    return err;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (modoLectura) { navigate("/paso2"); return; }

    const form = new FormData(e.target);
    const err  = validar(form);
    if (err.length) { setErrores(err); return; }

    let existingData = {};
    try {
      existingData = entrevistaStorage.get();
    } catch {
      entrevistaStorage.clear();
    }

    const payload = {
      ...Object.fromEntries(form.entries()),
      fecha: currentDate,   // ← Solo la fecha (YYYY-MM-DD)
      entrevistados,
      nivel_madre:  madre.nivel, duracion_madre: madre.duracion, tipo_madre: madre.tipo,
      nivel_padre:  padre.nivel, duracion_padre: padre.duracion, tipo_padre: padre.tipo,
      nivel_tutor:  tutor.nivel, duracion_tutor: tutor.duracion, tipo_tutor: tutor.tipo,
      vinculacion,
      especificar_vinculacion: especificarVinculacion,
    };

    setLoading(true);
    setErrorApi("");
    try {
      // 1. OBTENER EL TOKEN DEL STORAGE
      const token = localStorage.getItem("token");

      const res = await fetch(`${API}/entrevistas/step1`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          // 2. ENVIAR EL TOKEN AL BACKEND
          "Authorization": `Bearer ${token}` 
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        // Si el servidor responde 401 aquí, es porque el token no llegó o no sirve
        if (res.status === 401) {
          throw new Error("Sesión expirada. Por favor, vuelve a loguearte.");
        }
        const err = await res.json();
        throw new Error(err.error || "Error al guardar");
      }

      const { entrevista } = await res.json();
      const mergedInterview = {
        ...existingData,
        ...payload,
        entrevistaId: entrevista.id,
        modo: "editar",
        solo_lectura: false,
        solo_lectura_por_estado: false,
        puede_editar: true,
        isEditMode: true,
        isViewMode: false,
        estado_formulario: entrevista.estado_formulario || "EN_PROCESO",
        workflow: {
          ...entrevistaStorage.normalizeWorkflow({
            estado_formulario: entrevista.estado_formulario || "EN_PROCESO",
          }).workflow,
          ...(entrevista.workflow || {}),
        },
      };

      localStorage.setItem("entrevista_id", entrevista.id);
      const nextStored = entrevistaStorage.set(mergedInterview);
      setSaved(nextStored);

      navigate("/paso2");
    } catch (err) {
      setErrorApi(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStep1Submit = async (e) => {
    e.preventDefault();
    if (modoLectura) { navigate("/paso2"); return; }

    const form = new FormData(e.target);
    const err = validar(form);
    if (err.length) { setErrores(err); return; }

    let existingData = {};
    try {
      existingData = entrevistaStorage.get();
    } catch {
      entrevistaStorage.clear();
    }

    const payload = {
      ...Object.fromEntries(form.entries()),
      fecha: currentDate,
      entrevistados,
      nivel_madre: madre.nivel, duracion_madre: madre.duracion, tipo_madre: madre.tipo,
      nivel_padre: padre.nivel, duracion_padre: padre.duracion, tipo_padre: padre.tipo,
      nivel_tutor: tutor.nivel, duracion_tutor: tutor.duracion, tipo_tutor: tutor.tipo,
      vinculacion,
      especificar_vinculacion: especificarVinculacion,
    };

    setLoading(true);
    setErrorApi("");
    try {
      const token = localStorage.getItem("token");
      const entrevistaId = localStorage.getItem("entrevista_id");
      const isUpdatingExisting = formMode === "edit" && !!entrevistaId;
      const response = isUpdatingExisting
        ? await updateEntrevistaStep1(entrevistaId, payload, token)
        : await createEntrevistaStep1(payload, token);
      const entrevista = response?.entrevista || response?.data || response;
      const normalizedResponse = normalizarEntrevista(response);
      const workflow = entrevistaStorage.getWorkflow(normalizedResponse);
      const mergedInterview = {
        ...existingData,
        ...payload,
        ...normalizedResponse,
        entrevistaId: normalizedResponse.entrevistaId || entrevista.id || entrevistaId,
        modo: normalizedResponse.modo || existingData.modo || "editar",
        modo_solicitado: normalizedResponse.modo_solicitado || existingData.modo_solicitado || "",
        solo_lectura: normalizedResponse.solo_lectura ?? false,
        solo_lectura_por_estado: normalizedResponse.solo_lectura_por_estado ?? existingData.solo_lectura_por_estado ?? false,
        puede_editar: normalizedResponse.puede_editar ?? existingData.puede_editar ?? true,
        isEditMode: normalizedResponse.isEditMode ?? true,
        isViewMode: normalizedResponse.isViewMode ?? false,
        es_edicion: normalizedResponse.es_edicion ?? isUpdatingExisting,
        es_visualizacion: normalizedResponse.es_visualizacion ?? false,
        form_mode: normalizedResponse.form_mode || (isUpdatingExisting ? "edit" : "create"),
        estado_formulario: normalizedResponse.estado_formulario || entrevista.estado_formulario || "EN_PROCESO",
        workflow: {
          ...workflow,
          ...(entrevista.workflow || {}),
          solo_lectura: false,
        },
      };

      localStorage.setItem("entrevista_id", mergedInterview.entrevistaId);
      const nextStored = entrevistaStorage.set(mergedInterview);
      resetEstados(nextStored);
      navigate("/paso2");
    } catch (err) {
      if (err.status === 401) {
        setErrorApi("SesiÃ³n expirada. Por favor, vuelve a loguearte.");
        return;
      }
      setErrorApi(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <FormWrapper>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined');
        @keyframes fadeIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
        select {
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3E%3Cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3E%3C/svg%3E");
          background-position: right .75rem center; background-repeat: no-repeat; background-size: 1.25em; padding-right: 2.5rem !important;
        }
      `}</style>

      <div className="p-8 pb-4 text-center">
        <h1 className="text-2xl font-bold mb-8" style={{ color: "#2d3547" }}>Entrevista Familiar</h1>

        {/* Stepper */}
        <div className="flex items-center justify-center gap-4 md:gap-8 max-w-3xl mx-auto px-6 md:px-12 mb-8">
          {[
            { n:1, label:"Datos Básicos",    active:true  },
            { n:2, label:"Entorno Familiar", active:false },
            { n:3, label:"Expectativas",     active:false },
            { n:4, label:"Preguntas Extras", active:false },
          ].map((s, i, arr) => (
            <div key={s.n} className="flex items-center gap-4 md:gap-8 w-full">
              <div className="flex flex-col items-center z-10">
                <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold mb-2 shadow-md"
                  style={{
                    background: s.active ? P : "#e2e8f0",
                    color:      s.active ? "white" : "#94a3b8",
                    boxShadow:  s.active ? `0 4px 14px rgba(81,98,111,.35)` : "none",
                  }}>
                  {s.n}
                </div>
                <span className="text-xs font-semibold whitespace-nowrap" style={{ color: s.active ? P : "#94a3b8" }}>{s.label}</span>
              </div>
              {i < arr.length - 1 && <div className="h-1 flex-grow rounded-full bg-slate-200" />}
            </div>
          ))}
        </div>

        {/* Buscador - se mantiene igual */}
        <div className="w-full mb-8">
          {isViewMode && (
            <div className="flex items-center gap-4 bg-amber-50 border border-amber-200 rounded-xl px-5 py-3 mb-4">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-amber-500 text-xl">visibility</span>
                <div className="text-left">
                  <p className="text-sm font-semibold text-amber-800">Modo lectura</p>
                  <p className="text-xs text-amber-600">Estás viendo una entrevista previa. El formulario está bloqueado.</p>
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="px-6 py-4 flex items-center gap-3" style={{ background: "#2d3547" }}>
              <span className="material-symbols-outlined text-white text-2xl">manage_search</span>
              <div className="text-left">
                <p className="text-white font-semibold text-base leading-tight">Búsqueda de Entrevistas Previas</p>
                <p className="text-slate-300 text-xs mt-0.5">Buscar por nombre del estudiante</p>
              </div>
            </div>
            <div className="bg-white px-6 py-5">
              <div className="relative">
                <span className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                  <span className="material-symbols-outlined text-slate-400 text-xl">search</span>
                </span>
                <input 
                  type="text" 
                  value={query} 
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Escriba el nombre o apellido del estudiante..."
                  className="w-full pl-11 pr-11 py-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none transition-all text-sm text-slate-700"
                />
                {query && (
                  <button type="button" onClick={() => { setQuery(""); setResultados([]); }}
                    className="absolute inset-y-0 right-4 flex items-center text-slate-400 hover:text-slate-600 transition-colors">
                    <span className="material-symbols-outlined text-xl">close</span>
                  </button>
                )}
              </div>

              {query && (
                <div className="mt-3">
                  {buscando ? (
                    <div className="flex items-center gap-2 text-slate-400 py-3 px-2">
                      <span className="material-symbols-outlined text-lg animate-spin">progress_activity</span>
                      <p className="text-sm italic">Buscando...</p>
                    </div>
                  ) : resultados.length === 0 ? (
                    <div className="flex items-center gap-2 text-slate-400 py-3 px-2">
                      <span className="material-symbols-outlined text-lg">sentiment_dissatisfied</span>
                      <p className="text-sm italic">No se encontraron entrevistas con ese nombre.</p>
                    </div>
                  ) : (
                    <ul className="rounded-xl border border-slate-100 overflow-hidden divide-y divide-slate-100 max-h-56 overflow-y-auto">
                      {resultados.map((item) => {
                        const nombre = getResultadoPrincipal(item);
                        const fecha = getResultadoSecundario(item);
                        return (
                          <li key={item.id} className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-slate-50 transition-all">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
                                style={{ background: "rgba(81,98,111,.12)" }}>
                                <span className="material-symbols-outlined text-lg" style={{ color: P }}>person</span>
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-800 truncate">{nombre}</p>
                                <p className="text-xs text-slate-400">{fecha}{item.seccion ? ` · Sección ${item.seccion}` : ""}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <button type="button" onClick={() => handleView(item)}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition-all text-xs font-medium">
                                <span className="material-symbols-outlined text-base">visibility</span> Ver
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <form onSubmit={handleStep1Submit} className="p-8 pt-0 space-y-10">
        <fieldset disabled={modoLectura || loading} className={"space-y-10 " + (modoLectura ? "opacity-60 pointer-events-none select-none" : "")}>

          {/* Datos básicos */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Fecha de Entrevista
              </label>
              <input 
                name="fecha" 
                value={saved.fecha || currentDate} 
                readOnly 
                className="w-full px-4 py-3 rounded-lg border border-slate-300 bg-slate-50 text-slate-600 cursor-default font-medium" 
                type="text" 
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Formulario <span className="text-red-400">*</span></label>
              <input
                name="formulario"
                value={saved.formulario || ""}
                placeholder="0"
                className={INPUT}
                type="text"
                onChange={e => handleSavedFieldChange("formulario", e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Sección</label>
              <input
                name="seccion"
                value={saved.seccion || ""}
                placeholder="0"
                className={INPUT}
                type="text"
                onChange={e => handleSavedFieldChange("seccion", e.target.value)}
              />
            </div>
          </div>

          {/* Datos Personales del Estudiante */}
          <div className="pt-6 border-t border-slate-200">
            <div className="flex items-center gap-3 mb-6">
              <span className="material-symbols-outlined text-2xl" style={{ color: P }}>person</span>
              <h2 className="text-xl font-semibold text-slate-800">Datos Personales del Estudiante</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Nombre(s) <span className="text-red-400">*</span></label>
                <input
                  name="nombres"
                  value={saved.nombres || ""}
                  placeholder="Ingrese nombres"
                  className={INPUT}
                  type="text"
                  onChange={e => handleSavedFieldChange("nombres", e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Apellido(s) <span className="text-red-400">*</span></label>
                <input
                  name="apellidos"
                  value={saved.apellidos || ""}
                  placeholder="Ingrese apellidos"
                  className={INPUT}
                  type="text"
                  onChange={e => handleSavedFieldChange("apellidos", e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Sexo <span className="text-red-400">*</span></label>
                <select
                  name="sexo"
                  value={saved.sexo || ""}
                  className={SELECT}
                  onChange={e => handleSavedFieldChange("sexo", e.target.value)}
                >
                  <option value="">Seleccione</option>
                  <option value="M">Masculino</option>
                  <option value="F">Femenino</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Edad <span className="text-red-400">*</span></label>
                <input
                  name="edad"
                  value={saved.edad || ""}
                  placeholder="0"
                  className={INPUT}
                  type="number"
                  onChange={e => handleSavedFieldChange("edad", e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Entrevistados */}
          <div className="pt-6 border-t border-slate-200">
            <div className="flex items-center gap-3 mb-6">
              <span className="material-symbols-outlined text-2xl" style={{ color: P }}>groups</span>
              <h2 className="text-xl font-semibold text-slate-800">Información del Entrevistado</h2>
            </div>
            {entrevistados.map((ent, index) => (
              <div key={ent.id} className="mb-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Entrevistado {index + 1} <span className="text-red-400">*</span>
                    </label>
                    <input 
                      value={ent.nombre} 
                      onChange={e => handleNombreChange(index, e.target.value)}
                      placeholder="Nombre de quien asiste" 
                      className={INPUT} 
                      type="text" 
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Parentesco <span className="text-red-400">*</span></label>
                    <select 
                      value={ent.parentesco} 
                      onChange={e => handleParentescoChange(index, e.target.value)} 
                      className={SELECT}
                    >
                      <option value="">Seleccione relación</option>
                      <option value="madre">Madre</option>
                      <option value="padre">Padre</option>
                      <option value="madrastra">Madrastra</option>
                      <option value="padrastro">Padrastro</option>
                      <option value="tutor">Tutor Legal</option>
                      <option value="otro">Otro</option>
                    </select>
                    {ent.parentesco === "otro" && (
                      <div className="mt-4">
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Especifique el parentesco <span className="text-red-400">*</span>
                        </label>
                        <input 
                          value={ent.parentesco_otro} 
                          onChange={e => handleOtroChange(index, e.target.value)}
                          placeholder="Ej: Abuela, Tía, etc." 
                          className={INPUT} 
                          type="text" 
                        />
                      </div>
                    )}
                  </div>
                </div>
                {entrevistados.length > 1 && (
                  <div className="mt-2 flex justify-end">
                    <button 
                      type="button" 
                      onClick={() => removeEntrevistado(index)}
                      className="flex items-center gap-1 text-sm transition-all hover:opacity-70" 
                      style={{ color: "#c1393f" }}
                    >
                      <span className="material-symbols-outlined">delete</span> Eliminar
                    </button>
                  </div>
                )}
              </div>
            ))}
            <button 
              type="button" 
              onClick={addEntrevistado}
              className="px-6 py-2 rounded-full font-medium flex items-center gap-2 transition-all hover:opacity-80 text-sm text-white"
              style={{ background: P }}
            >
              <span className="text-lg">+</span> Agregar otra persona
            </button>
          </div>

          {/* Nivel académico */}
          <div className="pt-6 border-t border-slate-200">
            <div className="flex items-center gap-3 mb-6">
              <span className="material-symbols-outlined text-2xl" style={{ color: P }}>school</span>
              <h2 className="text-xl font-semibold text-slate-800">Nivel académico del Tutor(a)</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Nivel académico - Madre <span className="text-red-400">*</span></label>
                <NivelSelect hook={madre} onClearErrors={clearErrors} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Nivel académico - Padre <span className="text-red-400">*</span></label>
                <NivelSelect hook={padre} onClearErrors={clearErrors} />
              </div>
            </div>
            {mostrarTutorFields && (
              <div className="mt-8 pt-4">
                <div className="flex items-center gap-3 mb-4">
                  <span className="material-symbols-outlined text-xl" style={{ color: P }}>person_raised_hand</span>
                  <h3 className="text-lg font-semibold text-slate-800">Nivel académico - Tutor Legal</h3>
                </div>
                <div className="max-w-md">
                  <NivelSelect hook={tutor} onClearErrors={clearErrors} />
                </div>
                <p className="mt-2 text-xs text-slate-500 italic">Campo opcional — solo aplica si el entrevistado es el tutor legal</p>
              </div>
            )}
          </div>

          {/* Vinculación Institucional */}
          <div className="pt-6 border-t border-slate-200">
            <div className="flex items-center gap-3 mb-2">
              <span className="material-symbols-outlined text-2xl" style={{ color: P }}>link</span>
              <h2 className="text-xl font-semibold text-slate-800">Vinculación Institucional</h2>
            </div>
            <p className="text-sm text-slate-600 mb-4">Indicar si proviene de alguna obra salesiana:</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[
                { value: "oratorio",   label: "Oratorio" },
                { value: "centro",     label: "Centro Juvenil" },
                { value: "cooperador", label: "SSCC", subtitle: "Salesiano cooperador" },
                { value: "traslado",   label: "Traslado" },
                { value: "exalumno",   label: "Exalumno" },
              ].map(item => (
                <div 
                  key={item.value} 
                  onClick={() => handleVinculacionToggle(item.value)}
                  className="flex flex-col items-center justify-center gap-1 px-3 py-3 rounded-xl border cursor-pointer transition-all text-center min-h-[85px] select-none"
                  style={{
                    borderColor: vinculacion === item.value ? P : "#cbd5e1",
                    background:  vinculacion === item.value ? "rgba(81,98,111,.07)" : "white",
                    boxShadow:   vinculacion === item.value ? "inset 0 0 0 1px " + P : "none",
                  }}>
                  <div className="flex items-center gap-2">
                    <div style={{
                      width: "16px", height: "16px", borderRadius: "50%",
                      border: `2px solid ${vinculacion === item.value ? P : "#94a3b8"}`,
                      display: "flex", alignItems: "center", justifyContent: "center", transition: "all 0.2s ease",
                    }}>
                      {vinculacion === item.value && (
                        <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: P }} />
                      )}
                    </div>
                    <span className="text-sm font-bold" style={{ color: vinculacion === item.value ? P : "#475569" }}>{item.label}</span>
                  </div>
                  {item.subtitle && (
                    <span className="text-[10px] leading-tight uppercase tracking-tighter mt-1"
                      style={{ color: vinculacion === item.value ? P : "#94a3b8", opacity: 0.8 }}>
                      {item.subtitle}
                    </span>
                  )}
                </div>
              ))}
            </div>
            {vinculacion && !modoLectura && (
              <p className="mt-3 text-[10px] text-slate-400 italic animate-pulse">
                * Haz clic de nuevo en <strong>{vinculacion}</strong> para quitar la selección.
              </p>
            )}
            {vinculacion && (
              <div className="mt-6">
                <label className="block text-sm font-medium text-slate-700 mb-2">Especifique la relación</label>
                <textarea 
                  value={especificarVinculacion}
                  onChange={e => { setEspecificarVinculacion(e.target.value); clearErrors(); }}
                  placeholder="Detalles de la vinculación..." 
                  className={INPUT} 
                  rows={3} 
                />
              </div>
            )}
          </div>
        </fieldset>

        {/* Mensajes de error */}
        {errorApi && (
          <div className="mx-auto max-w-lg p-4 rounded-2xl border border-red-100 bg-red-50">
            <p className="text-red-800 text-sm font-semibold text-center">{errorApi}</p>
          </div>
        )}

        {errores.length > 0 && (
          <div className="mx-auto max-w-lg p-4 rounded-2xl border border-red-100 bg-red-50">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-red-500 flex items-center justify-center shadow-sm mt-0.5">
                <span className="material-symbols-outlined text-white text-lg">priority_high</span>
              </div>
              <div className="flex-1">
                <p className="text-red-900 text-sm font-bold mb-2">
                  Atención requerida — Falta{errores.length > 1 ? "n" : ""} {errores.length} campo{errores.length > 1 ? "s" : ""} por completar:
                </p>
                <ul className="space-y-1">
                  {errores.map((e, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-red-700 text-xs">
                      <span className="mt-0.5 w-1.5 h-1.5 rounded-full bg-red-400 flex-shrink-0" />
                      {e}
                    </li>
                  ))}
                </ul>
              </div>
              <button type="button" onClick={() => setErrores([])} className="text-red-400 hover:text-red-600 transition-colors flex-shrink-0">
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>
          </div>
        )}

        <FormFooter nextLabel="Siguiente" loading={loading} />
      </form>
    </FormWrapper>
  );
}
