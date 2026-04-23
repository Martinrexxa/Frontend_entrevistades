import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { saveInterviewAsPdf, printInterviewPdfFormat } from "../../pdfExport/lib/index";
import { entrevistaStorage } from "../../../shared/lib/entrevistaStorage";
import {
  TALLER_OPTIONS,
  normalizeTallerValue,
  pickFirstFilled,
} from "../../../shared/lib/entrevistaCatalogs";

const API   = import.meta.env.VITE_API_URL ?? "/api";
const P     = "#51626f";
const FOCUS = `focus:border-[#51626f] focus:ring-2 focus:ring-[#51626f]/10`;
const INPUT = `w-full px-4 py-3 rounded-lg border border-slate-300 outline-none transition-all ${FOCUS}`;
const STEP4_DRAFT_KEY = "entrevista_step4_draft";

function debugStep4(event, payload = {}) {
  try {
    console.log("[Step4Debug][ui]", event, payload);
  } catch {
    // Ignoramos errores de consola.
  }
}

const RequiredLabel = ({ children, className = "" }) => (
  <label className={`block text-sm font-medium text-slate-700 mb-4 ${className}`}>
    {children} <span className="text-red-500 ml-0.5">*</span>
  </label>
);
const OptionalLabel = ({ children, className = "" }) => (
  <label className={`block text-sm font-medium text-slate-700 mb-2 ${className}`}>
    {children} <span className="text-slate-400 text-xs font-normal ml-1">(opcional)</span>
  </label>
);

const FormWrapper = ({ children }) => (
  <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8 flex justify-center items-start">
    <div className="w-full max-w-4xl bg-white rounded-3xl shadow-xl overflow-hidden border border-slate-100">
      {children}
    </div>
  </div>
);

const Stepper = ({ pasoActual }) => {
  const pasos = [
    { n: 1, label: "Datos Básicos" },
    { n: 2, label: "Entorno Familiar" },
    { n: 3, label: "Expectativas" },
    { n: 4, label: "Preguntas Extras" },
  ];
  return (
    <div className="flex items-center justify-center gap-4 md:gap-8 max-w-3xl mx-auto px-6 md:px-12 mb-8">
      {pasos.map((s, i, arr) => {
        const completado = s.n < pasoActual;
        const activo     = s.n === pasoActual;
        return (
          <div key={s.n} className="flex items-center gap-4 md:gap-8 w-full">
            <div className="flex flex-col items-center z-10">
              <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold mb-2"
                style={{
                  background: completado ? "#22c55e" : activo ? P : "#e2e8f0",
                  color:      completado || activo ? "white" : "#94a3b8",
                  boxShadow:  activo ? `0 4px 14px rgba(81,98,111,.35)` : completado ? "0 4px 14px rgba(34,197,94,.35)" : "none",
                }}>
                {completado ? "✓" : s.n}
              </div>
              <span className="text-xs font-semibold whitespace-nowrap"
                style={{ color: completado ? "#22c55e" : activo ? P : "#94a3b8" }}>
                {s.label}
              </span>
            </div>
            {i < arr.length - 1 && (
              <div className="h-1 flex-grow rounded-full" style={{ background: completado ? "#22c55e" : "#e2e8f0" }} />
            )}
          </div>
        );
      })}
    </div>
  );
};

const RadioCard = ({ name, value, label, selected, onToggle }) => {
  const sel = selected === value;
  return (
    <div onClick={onToggle}
      className="flex items-center gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all select-none min-h-[52px]"
      style={{
        borderColor: sel ? P : "#cbd5e1",
        background:  sel ? "rgba(81,98,111,.07)" : "white",
        boxShadow:   sel ? `inset 0 0 0 1px ${P}` : "none",
      }}>
      <div style={{
        width: "16px", height: "16px", borderRadius: "50%", flexShrink: 0,
        border: `2px solid ${sel ? P : "#94a3b8"}`,
        display: "flex", alignItems: "center", justifyContent: "center",
        transition: "all .2s ease",
      }}>
        {sel && <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: P }} />}
      </div>
      <span className="text-sm font-semibold" style={{ color: sel ? P : "#475569" }}>{label}</span>
    </div>
  );
};

const StyledSelect = ({ name, value, onChange, children, className = "" }) => (
  <div className="relative">
    <select name={name} value={value} onChange={onChange}
      className={`appearance-none w-full px-4 py-3 pr-10 rounded-lg border border-slate-300 bg-white text-slate-700 outline-none cursor-pointer transition-all ${FOCUS} ${className}`}>
      {children}
    </select>
    <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 material-symbols-outlined text-lg">expand_more</span>
  </div>
);

function readStorage() {
  try { return entrevistaStorage.get(); }
  catch { window.localStorage.removeItem("entrevista"); return {}; }
}

function resolveActionUrl(data, keys) {
  const actions = data?.ui?.actions || {};
  for (const key of keys) {
    const value = data?.[key] ?? actions?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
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

function pickArray(...values) {
  return values.find(Array.isArray) || [];
}

function pickFirstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null);
}

function collectStep4UiSources(data = {}) {
  const aliases = getStep4Aliases(data);
  return [
    ...aliases.map((section) => section?.ui),
    data?.pagina4?.ui,
    data?.step4?.ui,
    data?.page4?.ui,
    data?.data?.ui,
    data?.entrevista?.ui,
    data?.formData?.ui,
    data?.ui,
  ].filter(isPlainObject);
}

function resolveUiBoolean(uiSources = [], selectors = []) {
  for (const selector of selectors) {
    if (uiSources.some((ui) => selector(ui) === true)) return true;
  }

  for (const selector of selectors) {
    if (uiSources.some((ui) => selector(ui) === false)) return false;
  }

  return undefined;
}

function resolveUiValue(uiSources = [], selectors = []) {
  for (const selector of selectors) {
    const value = pickFirstDefined(...uiSources.map((ui) => selector(ui)));
    if (value !== undefined && value !== null && value !== "") return value;
  }

  return undefined;
}

function resolveFeedbackMessage(...sources) {
  return pickFirstDefined(
    ...sources.flatMap((source) => [
      source?.message,
      source?.mensaje,
      source?.notification?.message,
      source?.toast?.message,
      source?.banner?.message,
    ])
  ) || "Datos guardados";
}

function hasVisibleMessageFlag(value) {
  return value === true;
}

function toSiNo(value, defaultValue = "") {
  if (value === "Si" || value === "No") return value;
  if (value === "Sí") return "Si";
  if (typeof value === "boolean") return value ? "Si" : "No";
  return defaultValue;
}

function getStep4Aliases(payload = {}) {
  const sources = [
    payload,
    payload?.data,
    payload?.entrevista,
    payload?.formData,
    payload?.pages,
    payload?.steps,
    payload?.data?.pages,
    payload?.data?.steps,
    payload?.entrevista?.pages,
    payload?.entrevista?.steps,
    payload?.formData?.pages,
    payload?.formData?.steps,
  ];
  const keys = ["step4", "step4Data", "paso4", "paso4Data", "pagina4", "page4", "page4Data"];
  return sources.flatMap((source) => keys.map((key) => source?.[key]));
}

function normalizeStep4Payload(payload = {}) {
  const root = payload?.entrevista || payload?.data || payload || {};
  const aliases = getStep4Aliases(payload);
  const flat = mergeSections(root, payload, ...aliases);
  const section = mergeSections(...aliases);
  const respuestaExtra = mergeSections(
    flat?.entrevista_respuesta_extra,
    root?.entrevista_respuesta_extra,
    payload?.entrevista_respuesta_extra,
    section?.entrevista_respuesta_extra
  );
  const rawHermanos = pickArray(
    flat?.hermanos,
    section?.hermanos,
    payload?.hermanos,
    root?.hermanos,
    root?.entrevista_hermano_exalumno,
    payload?.entrevista_hermano_exalumno
  );

  return {
    ...section,
    ...payload,
    modo: pickFirstDefined(section?.modo, root?.modo, payload?.modo),
    solo_lectura: pickFirstDefined(section?.solo_lectura, root?.solo_lectura, payload?.solo_lectura),
    solo_lectura_por_estado: pickFirstDefined(section?.solo_lectura_por_estado, root?.solo_lectura_por_estado, payload?.solo_lectura_por_estado),
    puede_editar: pickFirstDefined(section?.puede_editar, root?.puede_editar, payload?.puede_editar),
    isEditable: pickFirstDefined(section?.isEditable, root?.isEditable, payload?.isEditable),
    isEditMode: pickFirstDefined(section?.isEditMode, root?.isEditMode, payload?.isEditMode),
    isViewMode: pickFirstDefined(section?.isViewMode, root?.isViewMode, payload?.isViewMode),
    es_edicion: pickFirstDefined(section?.es_edicion, root?.es_edicion, payload?.es_edicion),
    es_visualizacion: pickFirstDefined(section?.es_visualizacion, root?.es_visualizacion, payload?.es_visualizacion),
    estado_formulario: pickFirstDefined(section?.estado_formulario, root?.estado_formulario, payload?.estado_formulario),
    workflow: {
      ...entrevistaStorage.normalizeWorkflow(root).workflow,
      ...(root?.workflow || {}),
      ...(payload?.workflow || {}),
      ...(section?.workflow || {}),
    },
    ui: mergeSections(root?.ui, payload?.ui, section?.ui),
    notification: mergeSections(root?.notification, payload?.notification, section?.notification),
    toast: mergeSections(root?.toast, payload?.toast, section?.toast),
    banner: mergeSections(root?.banner, payload?.banner, section?.banner),
    pagina4: mergeSections(root?.pagina4, section, extractStep4Draft(flat)),
    condicion_salud: pickFirstFilled(flat?.condicion_salud, toSiNo(respuestaExtra?.condicion_salud, "")) || "",
    condicion_salud_detalle: pickFirstFilled(flat?.condicion_salud_detalle, respuestaExtra?.condicion_salud_detalle) || "",
    medicamento: pickFirstFilled(flat?.medicamento, respuestaExtra?.medicamento) || "",
    medicamento_detalle: pickFirstFilled(flat?.medicamento_detalle, respuestaExtra?.medicamento_detalle) || "",
    supervisor_extraescolar: pickFirstFilled(flat?.supervisor_extraescolar, respuestaExtra?.supervisor_extraescolar) || "",
    supervisor_otro_especifico: pickFirstFilled(flat?.supervisor_otro_especifico, respuestaExtra?.supervisor_otro_especifico) || "",
    padres_fuera: pickFirstFilled(flat?.padres_fuera, toSiNo(respuestaExtra?.padres_fuera, "")) || "",
    padres_fuera_detalle: pickFirstFilled(flat?.padres_fuera_detalle, respuestaExtra?.padres_fuera_detalle) || "",
    pais_madre: pickFirstFilled(flat?.pais_madre, respuestaExtra?.cat_pais_entrevista_respuesta_extra_pais_madre_idTocat_pais?.nombre) || "",
    pais_madre_otro: pickFirstFilled(flat?.pais_madre_otro, respuestaExtra?.pais_madre_otro) || "",
    pais_padre: pickFirstFilled(flat?.pais_padre, respuestaExtra?.cat_pais_entrevista_respuesta_extra_pais_padre_idTocat_pais?.nombre) || "",
    pais_padre_otro: pickFirstFilled(flat?.pais_padre_otro, respuestaExtra?.pais_padre_otro) || "",
    observaciones_padres_fuera: pickFirstFilled(flat?.observaciones_padres_fuera, respuestaExtra?.observaciones_padres_fuera) || "",
    tipo_casa: pickFirstFilled(flat?.tipo_casa, respuestaExtra?.tipo_casa) || "",
    estado_padres: pickFirstFilled(flat?.estado_padres, respuestaExtra?.estado_padres) || "",
    convive_padres: pickFirstFilled(flat?.convive_padres, respuestaExtra?.convive_padres) || "",
    figuras_familiares: pickFirstFilled(flat?.figuras_familiares, respuestaExtra?.figuras_familiares) || "",
    hermanos_exalumnos_si_no: pickFirstFilled(flat?.hermanos_exalumnos_si_no, toSiNo(respuestaExtra?.hermanos_exalumnos_si_no, "")) || "",
    hermanos: rawHermanos.map((h) => ({
      nombre: h?.nombre || "",
      anio: h?.anio?.toString?.() || h?.anio_graduacion?.toString?.() || "",
      taller: normalizeTallerValue(
        pickFirstFilled(h?.taller, h?.taller_codigo, h?.taller_label, h?.cat_taller?.codigo, h?.cat_taller?.nombre)
      ) || h?.taller || h?.cat_taller?.codigo || "",
      tipo: h?.tipo || h?.tipo_parentesco || "hermano",
      otro_especifico: h?.otro_especifico || "",
    })),
    valoracion_familia: pickFirstFilled(flat?.valoracion_familia?.toString?.(), respuestaExtra?.valoracion_familia?.toString?.()) || "",
    observaciones_internas: pickFirstFilled(flat?.observaciones_internas, respuestaExtra?.observaciones_internas) || "",
  };
}

const REVIEW_SUCCESS_MESSAGE = "Los datos ya fueron guardados. Ahora puedes revisarlos antes de finalizar.";
const FINALIZED_MESSAGE = "Esta entrevista ya fue finalizada y no se puede editar.";

function getUiWorkflowState(data = {}) {
  if (entrevistaStorage.isBackendFinalized(data)) return "FINALIZADO";
  if (entrevistaStorage.isBackendSavedForReview(data)) return "GUARDADO_PARA_REVISION";
  return "EN_PROCESO";
}

function clearLegacyReviewState(data = {}) {
  return entrevistaStorage.clearTransientReviewState({
    ...data,
    puede_finalizar: false,
    esta_guardada: false,
  });
}

const STEP4_DRAFT_FIELDS = [
  "condicion_salud",
  "condicion_salud_detalle",
  "medicamento",
  "medicamento_detalle",
  "supervisor_extraescolar",
  "supervisor_otro_especifico",
  "padres_fuera",
  "padres_fuera_detalle",
  "pais_madre",
  "pais_madre_otro",
  "pais_padre",
  "pais_padre_otro",
  "observaciones_padres_fuera",
  "tipo_casa",
  "estado_padres",
  "convive_padres",
  "figuras_familiares",
  "hermanos_exalumnos_si_no",
  "hermanos",
  "valoracion_familia",
  "observaciones_internas",
];

function extractStep4Draft(data = {}) {
  const source = mergeSections(data?.pagina4, data);

  return STEP4_DRAFT_FIELDS.reduce((draft, field) => {
    if (source[field] !== undefined) {
      draft[field] = source[field];
    }
    return draft;
  }, {});
}

function hasMeaningfulHermanoDraft(items = []) {
  return items.some((item) => (
    Boolean(item?.nombre?.trim?.())
    || Boolean(item?.anio?.toString?.().trim?.())
    || Boolean(item?.taller?.trim?.())
    || Boolean(item?.otro_especifico?.trim?.())
  ));
}

function hasMeaningfulStep4Draft(data = {}) {
  const draft = extractStep4Draft(data);

  return STEP4_DRAFT_FIELDS.some((field) => {
    const value = draft[field];

    if (field === "hermanos") {
      return Array.isArray(value) && hasMeaningfulHermanoDraft(value);
    }

    if (value == null) return false;
    return String(value).trim() !== "";
  });
}

function shouldUseStoredStep4Data(data = {}, entrevistaId = "") {
  const source = mergeSections(data?.pagina4, data);
  const currentInterviewId = String(
    source?.entrevistaId
    || source?.id
    || window.localStorage.getItem("entrevista_id")
    || ""
  );
  const targetInterviewId = String(entrevistaId || "");

  if (targetInterviewId && currentInterviewId && currentInterviewId !== targetInterviewId) {
    return false;
  }

  return hasMeaningfulStep4Draft(source);
}

function buildStep4DraftFromState(state = {}) {
  return {
    condicion_salud: state.condicionSalud || "",
    condicion_salud_detalle: state.condicionSalud === "Si" ? (state.condicionSaludDetalle || "") : "",
    medicamento: state.medicamento || "",
    medicamento_detalle:
      state.medicamento === "Si" || state.medicamento === "Tal vez"
        ? (state.medicamentoDetalle || "")
        : "",
    supervisor_extraescolar: state.supervisorExtra || "",
    supervisor_otro_especifico: state.supervisorExtra === "Otro" ? (state.supervisorOtroEsp || "") : "",
    padres_fuera: state.padresFuera || "",
    padres_fuera_detalle: state.padresFuera === "Si" ? (state.padresFueraDetalle || "") : "",
    pais_madre: state.padresFuera === "Si" ? (state.paisMadre || "") : "",
    pais_madre_otro: state.paisMadre === "Otro" ? (state.paisMadreOtro || "") : "",
    pais_padre: state.padresFuera === "Si" ? (state.paisPadre || "") : "",
    pais_padre_otro: state.paisPadre === "Otro" ? (state.paisPadreOtro || "") : "",
    observaciones_padres_fuera: state.padresFuera === "Si" ? (state.obsPadresFuera || "") : "",
    tipo_casa: state.tipoCasa || "",
    estado_padres: state.estadoPadres || "",
    convive_padres: state.convivePadres || "",
    figuras_familiares: state.figurasFamiliares || "",
    hermanos_exalumnos_si_no: state.mostrarHermanos ? "Si" : state.hermanosNo ? "No" : "",
    hermanos: state.mostrarHermanos ? (state.hermanos || []) : [],
    valoracion_familia: state.valoracion || "",
    observaciones_internas: state.obsInternas || "",
  };
}

function getScopedStep4DraftKey(entrevistaId = "") {
  const normalizedId = String(entrevistaId || localStorage.getItem("entrevista_id") || "").trim();
  return normalizedId ? `${STEP4_DRAFT_KEY}:${normalizedId}` : "";
}

function readDedicatedStep4Draft(entrevistaId = "") {
  try {
    const scopedDraftKey = getScopedStep4DraftKey(entrevistaId);

    if (!scopedDraftKey) {
      window.localStorage.removeItem(STEP4_DRAFT_KEY);
      return {};
    }

    const rawDraft = window.localStorage.getItem(scopedDraftKey);
    const parsedDraft = rawDraft ? JSON.parse(rawDraft) : {};
    const currentInterviewId = String(entrevistaId || localStorage.getItem("entrevista_id") || "");
    const draftInterviewId = String(parsedDraft?.entrevistaId || "");

    debugStep4("readDedicatedStep4Draft:start", {
      currentInterviewId,
      draftInterviewId,
      hasRawDraft: Boolean(rawDraft),
      rawDraftKeys: parsedDraft && typeof parsedDraft === "object" ? Object.keys(parsedDraft) : [],
    });

    if (
      parsedDraft
      && typeof parsedDraft === "object"
      && currentInterviewId
      && draftInterviewId === currentInterviewId
    ) {
      debugStep4("readDedicatedStep4Draft:apply", {
        currentInterviewId,
        fields: Object.keys(extractStep4Draft(parsedDraft)),
      });
      return extractStep4Draft(parsedDraft);
    }
  } catch {
    window.localStorage.removeItem(STEP4_DRAFT_KEY);
  }

  return {};
}

function writeDedicatedStep4Draft(draftPatch = {}, entrevistaId = "") {
  try {
    const scopedDraftKey = getScopedStep4DraftKey(entrevistaId);

    if (!scopedDraftKey) {
      window.localStorage.removeItem(STEP4_DRAFT_KEY);
      return;
    }

    debugStep4("writeDedicatedStep4Draft", {
      entrevistaId: String(entrevistaId || localStorage.getItem("entrevista_id") || ""),
      fields: Object.keys(draftPatch || {}),
    });
    window.localStorage.setItem(scopedDraftKey, JSON.stringify({
      entrevistaId: String(entrevistaId || localStorage.getItem("entrevista_id") || ""),
      ...draftPatch,
    }));
  } catch {
    // Ignoramos fallos puntuales de localStorage.
  }
}

function readStep4Storage() {
  const current = entrevistaStorage.get();
  const dedicatedDraft = readDedicatedStep4Draft(current?.entrevistaId || current?.id);

  debugStep4("readStep4Storage:start", {
    interviewId: current?.entrevistaId || current?.id || localStorage.getItem("entrevista_id") || "",
    currentKeys: Object.keys(current || {}),
    dedicatedDraftKeys: Object.keys(dedicatedDraft || {}),
    hasDedicatedDraft: hasMeaningfulStep4Draft(dedicatedDraft),
  });

  if (hasMeaningfulStep4Draft(dedicatedDraft)) {
    debugStep4("readStep4Storage:returnDedicatedDraft", {
      interviewId: current?.entrevistaId || current?.id || localStorage.getItem("entrevista_id") || "",
    });
    return normalizeStep4Payload({
      ...current,
      ...dedicatedDraft,
      pagina4: mergeSections(current?.pagina4, dedicatedDraft),
    });
  }

  const nestedDraft = extractStep4Draft(current?.pagina4 || {});
  const merged = { ...current, ...dedicatedDraft };

  STEP4_DRAFT_FIELDS.forEach((field) => {
    const nestedValue = nestedDraft[field];

    if (nestedValue === undefined) return;

    if (field === "hermanos") {
      if (Array.isArray(nestedValue) && (hasMeaningfulHermanoDraft(nestedValue) || !Array.isArray(current[field]) || current[field].length === 0)) {
        merged[field] = nestedValue;
      }
      return;
    }

    const rootValue = current[field];
    const nestedIsMeaningful = String(nestedValue ?? "").trim() !== "";
    const rootIsEmpty = rootValue == null || String(rootValue).trim() === "";

    if (nestedIsMeaningful || rootIsEmpty) {
      merged[field] = nestedValue;
    }
  });

  return normalizeStep4Payload(merged);
}

function buildReviewUiState(baseUi = {}) {
  return {
    ...baseUi,
    actions: {
      ...(baseUi?.actions || {}),
      primary_label: undefined,
      primary_visible: false,
      final_step_label: "Finalizar",
      final_visible: true,
    },
    labels: {
      ...(baseUi?.labels || {}),
      final_step_submit: "Finalizar",
    },
    flags: {
      ...(baseUi?.flags || {}),
      can_finalize: true,
      is_saved: true,
      show_primary_action: false,
      show_final_action: true,
    },
    primary_label: undefined,
    primary_visible: false,
    final_step_label: "Finalizar",
    final_step_submit: "Finalizar",
    final_visible: true,
    show_primary_action: false,
    show_final_action: true,
    can_finalize: true,
    is_saved: true,
  };
}

const PAISES   = ["Haití","Estados Unidos","Venezuela","España","Italia","Colombia","China","Cuba","Puerto Rico","Francia","Otro"];
const TALLERES = TALLER_OPTIONS.map((option) => option.value);
const TIPOS_HERMANO = [
  { value: "hermano",           label: "hermano(a)" },
  { value: "hermano exalumno",  label: "hermano(a) exalumno(a)" },
  { value: "pariente exalumno", label: "pariente exalumno" },
  { value: "pariente",          label: "pariente" },
];
const mostrarParentesco = (tipo) => tipo === "pariente exalumno" || tipo === "pariente";

export default function Step4Form() {
  const navigate    = useNavigate();
  const formRef     = useRef(null);
  const skipDraftPersistenceRef = useRef(false);
  const s = readStep4Storage();
  const [storedData, setStoredData] = useState(s);
  const workflowState = entrevistaStorage.getWorkflow(storedData);
  const nuevaEntrevistaUrl = resolveActionUrl(storedData, ["nuevaEntrevistaUrl", "nuevaUrl", "nueva", "crear_nueva"]);
  const uiSources = collectStep4UiSources(storedData);
  const resolvedUi = mergeSections(...uiSources);
  const uiWorkflowState = getUiWorkflowState(storedData);
  const isFinalized = uiWorkflowState === "FINALIZADO";
  const isReviewMode = uiWorkflowState === "GUARDADO_PARA_REVISION";
  const isSaved = pickFirstDefined(
    storedData?.esta_guardada,
    storedData?.saved,
    storedData?.guardado_exitoso,
    storedData?.workflow?.esta_guardada,
    resolvedUi?.is_saved,
    resolvedUi?.flags?.is_saved,
    isReviewMode,
  ) === true;
  const canFinalize = pickFirstDefined(
    storedData?.puede_finalizar,
    storedData?.workflow?.puede_finalizar,
    resolvedUi?.can_finalize,
    resolvedUi?.flags?.can_finalize,
    isSaved,
  ) === true;
  const isStateBlocked =
    isFinalized
    || storedData?.solo_lectura_por_estado === true
    || storedData?.isReadOnlyByStatus === true
    || storedData?.blockedByWorkflow === true
    || resolvedUi?.flags?.blockedByWorkflow === true;
  const isVisualReadOnly = isReviewMode || isStateBlocked;
  const resolvedFinalActionLabel = resolveUiValue(uiSources, [
    (ui) => ui?.final_step_submit,
    (ui) => ui?.final_step_label,
    (ui) => ui?.labels?.final_step_submit,
    (ui) => ui?.actions?.final_step_label,
  ]) || (canFinalize ? "Finalizar" : "Guardar");
  const saveButtonLabel = "Guardar";
  const finalActionLabel = resolvedFinalActionLabel === "Guardar" ? "Finalizar" : resolvedFinalActionLabel;
  const buttonMode = isFinalized ? "none" : canFinalize ? "finalize" : "save";
  const showPrimaryAction = buttonMode === "save";
  const showFinalAction = buttonMode === "finalize";
  const showExportActions = buttonMode === "finalize" || isFinalized || isReviewMode;

  const [showSuccess,      setShowSuccess]      = useState(false);
  const [showPrintConfirm, setShowPrintConfirm] = useState(false);
  const [isSaving,         setIsSaving]         = useState(false);
  const [isFinalizing,     setIsFinalizing]     = useState(false);
  const [alertas,          setAlertas]          = useState([]);
  const [errorApi,         setErrorApi]         = useState("");   // ← nuevo

  const [successFeedbackMessage, setSuccessFeedbackMessage] = useState("Datos guardados");

  const handleCreateNew = () => {
    skipDraftPersistenceRef.current = true;
    window.localStorage.removeItem(STEP4_DRAFT_KEY);
    entrevistaStorage.clearAll();
    navigate(nuevaEntrevistaUrl || "/", { replace: true });
  };

  const [condicionSalud,        setCondicionSalud]        = useState(s.condicion_salud            || "");
  const [condicionSaludDetalle, setCondicionSaludDetalle] = useState(s.condicion_salud_detalle    || "");
  const [medicamento,           setMedicamento]           = useState(s.medicamento                || "");
  const [medicamentoDetalle,    setMedicamentoDetalle]    = useState(s.medicamento_detalle        || "");
  const [supervisorExtra,       setSupervisorExtra]       = useState(s.supervisor_extraescolar    || "");
  const [supervisorOtroEsp,     setSupervisorOtroEsp]     = useState(s.supervisor_otro_especifico || "");
  const [padresFuera,           setPadresFuera]           = useState(s.padres_fuera               || "");
  const [padresFueraDetalle,    setPadresFueraDetalle]    = useState(s.padres_fuera_detalle       || "");
  const [paisMadre,             setPaisMadre]             = useState(s.pais_madre                 || "");
  const [paisMadreOtro,         setPaisMadreOtro]         = useState(s.pais_madre_otro            || "");
  const [paisPadre,             setPaisPadre]             = useState(s.pais_padre                 || "");
  const [paisPadreOtro,         setPaisPadreOtro]         = useState(s.pais_padre_otro            || "");
  const [obsPadresFuera,        setObsPadresFuera]        = useState(s.observaciones_padres_fuera || "");
  const [tipoCasa,              setTipoCasa]              = useState(s.tipo_casa                  || "");
  const [estadoPadres,          setEstadoPadres]          = useState(s.estado_padres              || "");
  const [convivePadres,         setConvivePadres]         = useState(s.convive_padres             || "");
  const [figurasFamiliares,     setFigurasFamiliares]     = useState(s.figuras_familiares         || "");
  const [mostrarHermanos,       setMostrarHermanos]       = useState(s.hermanos_exalumnos_si_no === "Si" || (s.hermanos?.length > 0));
  const [hermanosNo,            setHermanosNo]            = useState(s.hermanos_exalumnos_si_no === "No");
  const [valoracion,            setValoracion]            = useState(s.valoracion_familia         || "");
  const [obsInternas,           setObsInternas]           = useState(s.observaciones_internas     || "");

  const initHermanos = s.hermanos?.length > 0
    ? s.hermanos.map((item) => ({
        ...item,
        taller: normalizeTallerValue(
          pickFirstFilled(item?.taller, item?.taller_codigo, item?.taller_label, item?.taller_nombre)
        ) || item?.taller || "",
      }))
    : s.hermanos_nombre
      ? [{
          nombre: s.hermanos_nombre,
          anio: s.hermanos_anio,
          taller: normalizeTallerValue(s.hermanos_taller) || s.hermanos_taller,
          tipo: "hermano",
          otro_especifico: "",
        }]
      : [];
  const [hermanos, setHermanos] = useState(initHermanos);

  const applyStep4Data = (data = {}) => {
    const nextHermanos = Array.isArray(data.hermanos)
      ? data.hermanos.map((item) => ({
          ...item,
          taller: normalizeTallerValue(
            pickFirstFilled(item?.taller, item?.taller_codigo, item?.taller_label, item?.taller_nombre)
          ) || item?.taller || "",
        }))
      : [];
    setCondicionSalud(data.condicion_salud || "");
    setCondicionSaludDetalle(data.condicion_salud_detalle || "");
    setMedicamento(data.medicamento || "");
    setMedicamentoDetalle(data.medicamento_detalle || "");
    setSupervisorExtra(data.supervisor_extraescolar || "");
    setSupervisorOtroEsp(data.supervisor_otro_especifico || "");
    setPadresFuera(data.padres_fuera || "");
    setPadresFueraDetalle(data.padres_fuera_detalle || "");
    setPaisMadre(data.pais_madre || "");
    setPaisMadreOtro(data.pais_madre_otro || "");
    setPaisPadre(data.pais_padre || "");
    setPaisPadreOtro(data.pais_padre_otro || "");
    setObsPadresFuera(data.observaciones_padres_fuera || "");
    setTipoCasa(data.tipo_casa || "");
    setEstadoPadres(data.estado_padres || "");
    setConvivePadres(data.convive_padres || "");
    setFigurasFamiliares(data.figuras_familiares || "");
    setMostrarHermanos(data.hermanos_exalumnos_si_no === "Si" || nextHermanos.length > 0);
    setHermanosNo(data.hermanos_exalumnos_si_no === "No");
    setHermanos(nextHermanos);
    setValoracion(data.valoracion_familia || "");
    setObsInternas(data.observaciones_internas || "");
  };

  const addHermano    = () => setHermanos(h => [...h, { nombre: "", anio: "", taller: "", tipo: "hermano", otro_especifico: "" }]);
  const removeHermano = (i) => setHermanos(h => h.filter((_, j) => j !== i));
  const updateHermano = (i, field, val) => setHermanos(h => { const a = [...h]; a[i] = { ...a[i], [field]: val }; return a; });

  const toggle = (val, getter, setter) => {
    if (isVisualReadOnly) return;
    setter(getter === val ? "" : val);
  };

  const syncStoredInterview = (patch) => {
    const current = readStep4Storage();
    const next = entrevistaStorage.set({
      ...current,
      ...patch,
      workflow: {
        ...current.workflow,
        ...(patch.workflow || {}),
      },
    });
    setStoredData(next);
    return next;
  };

  const persistCurrentDraft = () => {
    if (skipDraftPersistenceRef.current) {
      return storedData;
    }

    const current = readStep4Storage();
    const draftPatch = buildStep4DraftFromState({
      condicionSalud,
      condicionSaludDetalle,
      medicamento,
      medicamentoDetalle,
      supervisorExtra,
      supervisorOtroEsp,
      padresFuera,
      padresFueraDetalle,
      paisMadre,
      paisMadreOtro,
      paisPadre,
      paisPadreOtro,
      obsPadresFuera,
      tipoCasa,
      estadoPadres,
      convivePadres,
      figurasFamiliares,
      mostrarHermanos,
      hermanosNo,
      hermanos,
      valoracion,
      obsInternas,
    });

    const next = entrevistaStorage.set({
      ...current,
      ...draftPatch,
      pagina4: mergeSections(current?.pagina4, draftPatch),
    });

    debugStep4("persistCurrentDraft", {
      interviewId: next?.entrevistaId || next?.id || localStorage.getItem("entrevista_id") || "",
      fields: Object.keys(draftPatch || {}),
    });

    writeDedicatedStep4Draft(draftPatch, next?.entrevistaId || next?.id);

    setStoredData(next);
    return next;
  };

  const buildStep4SavePatch = (current, normalizedResponse = {}, responseEnvelope = {}) => {
    const fullResponse = mergeSections(responseEnvelope, normalizedResponse);
    const mergedWorkflow = entrevistaStorage.normalizeWorkflow({
      ...current,
      ...fullResponse,
      workflow: {
        ...current.workflow,
        ...(responseEnvelope.workflow || {}),
        ...(normalizedResponse.workflow || {}),
      },
    }).workflow;

    const normalizedFinalized = {
      ...fullResponse,
      estado_formulario: normalizedResponse?.estado_formulario || mergedWorkflow.estado,
      workflow: {
        ...mergedWorkflow,
        ...(normalizedResponse?.workflow || {}),
      },
    };

    const isFinalized = entrevistaStorage.isBackendFinalized(normalizedFinalized);

    if (isFinalized) {
      return {
        ...fullResponse,
        modo: "ver",
        solo_lectura: true,
        solo_lectura_por_estado: true,
        puede_editar: false,
        isEditMode: false,
        isViewMode: true,
        es_edicion: false,
        es_visualizacion: true,
        estado_formulario: "FINALIZADO",
        workflow: {
          ...current.workflow,
          ...(responseEnvelope.workflow || {}),
          ...(normalizedResponse.workflow || {}),
          estado: "FINALIZADO",
          puede_editar: false,
          solo_lectura: true,
          puede_finalizar: false,
          esta_guardada: true,
          esta_finalizada: true,
        },
        ...entrevistaStorage.clearTransientReviewState({}),
      };
    }

    const normalizedSaved = {
      ...fullResponse,
      estado_formulario: normalizedResponse?.estado_formulario || mergedWorkflow.estado,
      workflow: {
        ...mergedWorkflow,
        ...(normalizedResponse?.workflow || {}),
      },
    };
    const backendConfirmedSaved = entrevistaStorage.isBackendSavedForReview(normalizedSaved);

    if (!backendConfirmedSaved) {
      return clearLegacyReviewState({
        ...current,
        ...fullResponse,
        modo: "editar",
        solo_lectura: false,
        solo_lectura_por_estado: false,
        puede_editar: true,
        isEditMode: true,
        isViewMode: false,
        es_edicion: true,
        es_visualizacion: false,
        estado_formulario: "EN_PROCESO",
        workflow: {
          ...current.workflow,
          ...(responseEnvelope.workflow || {}),
          ...(normalizedResponse.workflow || {}),
          estado: "EN_PROCESO",
          puede_editar: true,
          solo_lectura: false,
          puede_finalizar: false,
          esta_guardada: false,
          esta_finalizada: false,
        },
        blockedByWorkflow: false,
        isReadOnlyByStatus: false,
        ui: mergeSections(current.ui, responseEnvelope?.ui, normalizedResponse?.ui),
        pagina4: mergeSections(current?.pagina4, responseEnvelope?.pagina4, normalizedResponse?.pagina4),
      });
    }

    return {
      ...fullResponse,
      modo: "ver",
      solo_lectura: true,
      solo_lectura_por_estado: false,
      puede_editar: false,
      isEditMode: false,
      isViewMode: true,
      es_edicion: false,
      es_visualizacion: true,
      estado_formulario: "GUARDADO",
      workflow: {
        ...current.workflow,
        ...(responseEnvelope.workflow || {}),
        ...(normalizedResponse.workflow || {}),
        estado: "GUARDADO",
        puede_editar: false,
        solo_lectura: true,
        puede_finalizar: true,
        esta_guardada: true,
        esta_finalizada: false,
      },
      puede_finalizar: true,
      esta_guardada: true,
      blockedByWorkflow: false,
      isReadOnlyByStatus: false,
      ...entrevistaStorage.clearTransientReviewState({}),
      ui: mergeSections(current.ui, responseEnvelope?.ui, normalizedResponse?.ui),
      pagina4: mergeSections(current?.pagina4, responseEnvelope?.pagina4, normalizedResponse?.pagina4),
    };
  };

  // Auto-guardado
  useEffect(() => {
    if (isVisualReadOnly || skipDraftPersistenceRef.current) return;
    persistCurrentDraft();
  }, [
    condicionSalud, condicionSaludDetalle, medicamento, medicamentoDetalle,
    supervisorExtra, supervisorOtroEsp, padresFuera, padresFueraDetalle,
    paisMadre, paisMadreOtro, paisPadre, paisPadreOtro, obsPadresFuera,
    tipoCasa, estadoPadres, convivePadres, figurasFamiliares,
    mostrarHermanos, hermanosNo, hermanos, valoracion, obsInternas,
  ]);

  useEffect(() => {
    return () => {
      if (skipDraftPersistenceRef.current) return;

      try {
        const current = readStep4Storage();
        const draftPatch = buildStep4DraftFromState({
          condicionSalud,
          condicionSaludDetalle,
          medicamento,
          medicamentoDetalle,
          supervisorExtra,
          supervisorOtroEsp,
          padresFuera,
          padresFueraDetalle,
          paisMadre,
          paisMadreOtro,
          paisPadre,
          paisPadreOtro,
          obsPadresFuera,
          tipoCasa,
          estadoPadres,
          convivePadres,
          figurasFamiliares,
          mostrarHermanos,
          hermanosNo,
          hermanos,
          valoracion,
          obsInternas,
        });

        entrevistaStorage.set({
          ...current,
          ...draftPatch,
          pagina4: mergeSections(current?.pagina4, draftPatch),
        });
      } catch {
        // No bloqueamos la navegación si localStorage falla.
      }
    };
  }, [
    condicionSalud, condicionSaludDetalle, medicamento, medicamentoDetalle,
    supervisorExtra, supervisorOtroEsp, padresFuera, padresFueraDetalle,
    paisMadre, paisMadreOtro, paisPadre, paisPadreOtro, obsPadresFuera,
    tipoCasa, estadoPadres, convivePadres, figurasFamiliares,
    mostrarHermanos, hermanosNo, hermanos, valoracion, obsInternas,
  ]);

  useEffect(() => {
    const entrevistaId = localStorage.getItem("entrevista_id");
    const token = localStorage.getItem("token");
    if (!entrevistaId || !token) return;

    let cancelled = false;

    const loadStep4 = async () => {
      try {
        const current = readStep4Storage();
        const dedicatedDraft = readDedicatedStep4Draft(entrevistaId);
        const currentWithDedicatedDraft = hasMeaningfulStep4Draft(dedicatedDraft)
          ? normalizeStep4Payload({
              ...current,
              ...dedicatedDraft,
              pagina4: mergeSections(current?.pagina4, dedicatedDraft),
            })
          : current;

        if (hasMeaningfulStep4Draft(dedicatedDraft)) {
          debugStep4("loadStep4:useDedicatedDraft", {
            entrevistaId,
            fields: Object.keys(dedicatedDraft || {}),
          });
          const next = entrevistaStorage.set(currentWithDedicatedDraft);
          if (!cancelled) {
            setStoredData(next);
            applyStep4Data(currentWithDedicatedDraft);
            setErrorApi("");
          }
          return;
        }

        const shouldReuseLocalDraft = shouldUseStoredStep4Data(currentWithDedicatedDraft, entrevistaId);

        debugStep4("loadStep4:decision", {
          entrevistaId,
          shouldReuseLocalDraft,
          currentKeys: Object.keys(currentWithDedicatedDraft || {}),
        });

        if (shouldReuseLocalDraft) {
          const workflow = entrevistaStorage.normalizeWorkflow(currentWithDedicatedDraft).workflow;
          const next = entrevistaStorage.set(
            workflow.estado === "EN_PROCESO"
              ? clearLegacyReviewState(currentWithDedicatedDraft)
              : entrevistaStorage.clearTransientReviewState(currentWithDedicatedDraft)
          );
          if (!cancelled) {
            setStoredData(next);
            applyStep4Data(next);
            setErrorApi("");
          }
          return;
        }

        const res = await fetch(`${API}/entrevistas/${entrevistaId}/step4`, {
          headers: { "Authorization": `Bearer ${token}` },
        });

        if (res.status === 401) {
          localStorage.clear();
          navigate("/login");
          return;
        }

        if (!res.ok) return;

        const payload = await res.json().catch(() => ({}));
        const normalized = normalizeStep4Payload(payload);
        if (cancelled || Object.keys(normalized).length === 0) return;
        const shouldPreserveLocalDraft = shouldUseStoredStep4Data(current, entrevistaId);
        const localDraft = shouldPreserveLocalDraft ? extractStep4Draft(current) : {};
        const merged = {
          ...current,
          ...normalized,
          ...localDraft,
          pagina4: shouldPreserveLocalDraft
            ? mergeSections(normalized?.pagina4, current?.pagina4, localDraft)
            : mergeSections(current?.pagina4, normalized?.pagina4),
        };
        const next = entrevistaStorage.set(
          getUiWorkflowState(merged) === "EN_PROCESO"
            ? clearLegacyReviewState(merged)
            : entrevistaStorage.clearTransientReviewState(merged)
        );

        setStoredData(next);
        applyStep4Data(next);
        setErrorApi("");
      } catch (err) {
        console.error("Error cargando paso 4:", err);
      }
    };

    loadStep4();

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const validar = () => {
    const errores = [];
    if (!condicionSalud)                     errores.push("Pregunta 20: Condición de salud del hijo");
    if (!medicamento)                        errores.push("Pregunta 21: Medicamento fijo o regular");
    if (!supervisorExtra)                    errores.push("Pregunta 22: Supervisor extraescolar");
    if (!padresFuera)                        errores.push("Pregunta 23: Padres fuera del país");
    if (!tipoCasa)                           errores.push("Pregunta 24: Tipo de vivienda");
    if (!estadoPadres)                       errores.push("Pregunta 25: Estado de vida de los padres");
    if (!convivePadres)                      errores.push("Pregunta 26: Con quién convive el estudiante");
    if (!figurasFamiliares)                  errores.push("Pregunta 27: Figuras familiares en el núcleo");
    if (!mostrarHermanos && !hermanosNo)     errores.push("Pregunta 28: Hermanos o exalumnos en IPISA");
    if (!valoracion)                         errores.push("Pregunta 29: Valoración de la familia");
    return errores;
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (canFinalize) {
      handleFinalizar();
      return;
    }
    if (isVisualReadOnly) return;

    const errores = validar();
    if (errores.length > 0) {
      setAlertas(errores);
      setTimeout(() => document.getElementById("alertas-validacion")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
      return;
    }

    // ── igual que Step2/Step3: leer el ID y llamar al backend ────────────
    const entrevistaId = localStorage.getItem("entrevista_id");
    const token = localStorage.getItem("token"); // Definimos el token aquí

    if (!entrevistaId) {
      setErrorApi("No se encontró el ID de la entrevista. Vuelva al paso 1.");
      setAlertas([]);
      return;
    }

    if (!token) {
      navigate("/login");
      return;
    }

    setAlertas([]);
    setErrorApi("");
    setIsSaving(true);

    try {
      const res = await fetch(`${API}/entrevistas/${entrevistaId}/step4`, {
        method:  "PUT",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}` // Se añade el token aquí
        },
        body: JSON.stringify({
          condicion_salud:            condicionSalud,
          condicion_salud_detalle:    condicionSalud === "Si" ? condicionSaludDetalle : "",
          medicamento,
          medicamento_detalle:        (medicamento === "Si" || medicamento === "Tal vez") ? medicamentoDetalle : "",
          supervisor_extraescolar:    supervisorExtra,
          supervisor_otro_especifico: supervisorExtra === "Otro" ? supervisorOtroEsp : "",
          padres_fuera:               padresFuera,
          padres_fuera_detalle:       padresFuera === "Si" ? padresFueraDetalle : "",
          pais_madre:                 padresFuera === "Si" ? paisMadre : "",
          pais_madre_otro:            paisMadre === "Otro" ? paisMadreOtro : "",
          pais_padre:                 padresFuera === "Si" ? paisPadre : "",
          pais_padre_otro:            paisPadre === "Otro" ? paisPadreOtro : "",
          observaciones_padres_fuera: padresFuera === "Si" ? obsPadresFuera : "",
          tipo_casa:                  tipoCasa,
          estado_padres:              estadoPadres,
          convive_padres:             convivePadres,
          figuras_familiares:         figurasFamiliares,
          hermanos_exalumnos_si_no:   mostrarHermanos ? "Si" : "No",
          hermanos:                   mostrarHermanos ? hermanos : [],
          valoracion_familia:         valoracion,
          observaciones_internas:     obsInternas || null,
        }),
      });

      // Manejo de token expirado (No autorizado)
      if (res.status === 401) {
        localStorage.clear();
        navigate("/login");
        return;
      }

      if (res.status === 409) {
        const payload = await res.json().catch(() => ({}));
        const conflictMessage = payload?.error || payload?.message || "";
        const alreadyFinalized = conflictMessage.toLowerCase().includes("finalizada");
        const savedMessage = resolveFeedbackMessage(payload);

        syncStoredInterview({
          modo: "ver",
          solo_lectura: true,
          solo_lectura_por_estado: alreadyFinalized,
          puede_editar: false,
          isEditMode: false,
          isViewMode: true,
          estado_formulario: alreadyFinalized ? "FINALIZADO" : "GUARDADO",
          workflow: {
            ...workflowState,
            estado: alreadyFinalized ? "FINALIZADO" : "GUARDADO",
            puede_editar: false,
            solo_lectura: true,
            puede_finalizar: !alreadyFinalized,
            esta_guardada: true,
            esta_finalizada: alreadyFinalized,
          },
          error: "",
          message: alreadyFinalized ? conflictMessage : savedMessage,
          mensaje: alreadyFinalized ? conflictMessage : savedMessage,
          ui: alreadyFinalized
            ? readStorage().ui || {}
            : buildReviewUiState(readStorage().ui || {}),
          pagina4: mergeSections(readStorage().pagina4, {
            ui: alreadyFinalized
              ? readStorage().pagina4?.ui || {}
              : buildReviewUiState(readStorage().pagina4?.ui || {}),
          }),
          notification: {
            ...(readStorage().notification || {}),
            visible: !alreadyFinalized,
            type: alreadyFinalized ? "error" : "success",
            message: alreadyFinalized ? conflictMessage : savedMessage,
          },
          toast: {
            ...(readStorage().toast || {}),
            visible: !alreadyFinalized,
            type: alreadyFinalized ? "error" : "success",
            message: alreadyFinalized ? conflictMessage : savedMessage,
          },
          banner: {
            ...(readStorage().banner || {}),
            visible: !alreadyFinalized,
            type: alreadyFinalized ? "error" : "success",
            message: alreadyFinalized ? conflictMessage : savedMessage,
          },
        });

        if (alreadyFinalized) {
          throw new Error(conflictMessage || "Esta entrevista ya no se puede editar. Es posible que ya haya sido finalizada.");
        }

        setSuccessFeedbackMessage(savedMessage);
        setShowSuccess(true);
        return;
      }

      if (!res.ok) {
        const e = await res.json();
        throw new Error(e.error || "Error al guardar");
      }

      const response = await res.json().catch(() => ({}));
      const current = readStorage();
      const normalizedResponse = normalizeStep4Payload(response);
      const savedMessage = resolveFeedbackMessage(response, normalizedResponse);
      const reviewUi = buildReviewUiState(
        mergeSections(current.ui, response?.ui, normalizedResponse?.ui)
      );
      syncStoredInterview({
        ...buildStep4SavePatch(current, normalizedResponse, response),
        message: savedMessage,
        mensaje: savedMessage,
        ui: reviewUi,
        pagina4: mergeSections(current?.pagina4, response?.pagina4, normalizedResponse?.pagina4, {
          ui: buildReviewUiState(
            mergeSections(
              current?.pagina4?.ui,
              response?.pagina4?.ui,
              normalizedResponse?.pagina4?.ui,
              reviewUi
            )
          ),
        }),
        notification: {
          ...(current.notification || {}),
          ...(response.notification || {}),
          visible: true,
          type: "success",
          message: savedMessage,
        },
        toast: {
          ...(current.toast || {}),
          ...(response.toast || {}),
          visible: true,
          type: "success",
          message: savedMessage,
        },
        banner: {
          ...(current.banner || {}),
          ...(response.banner || {}),
          visible: true,
          type: "success",
          message: savedMessage,
        },
      });
      setSuccessFeedbackMessage(savedMessage);
      setShowSuccess(true);
    } catch (err) {
      setErrorApi(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const getCurrentData = () => readStep4Storage();
  const handleSavePdf  = () => {
    if (!showExportActions) return;
    saveInterviewAsPdf(getCurrentData());
  };
  const handlePrint    = () => {
    if (!showExportActions) return;
    setShowPrintConfirm(true);
  };
  const confirmPrint   = () => { setShowPrintConfirm(false); printInterviewPdfFormat(getCurrentData()); };

  const closeSuccess = () => {
    skipDraftPersistenceRef.current = true;
    setShowSuccess(false);
    window.localStorage.removeItem(STEP4_DRAFT_KEY);
    syncStoredInterview({
      notification: { ...(readStorage().notification || {}), visible: false },
      toast: { ...(readStorage().toast || {}), visible: false },
      banner: { ...(readStorage().banner || {}), visible: false },
    });
  };

  const handleBack = () => {
    debugStep4("handleBack", {
      entrevistaId: localStorage.getItem("entrevista_id") || "",
    });
    persistCurrentDraft();
    navigate("/paso3");
  };

  const handleFinalizar = async () => {
    const entrevistaId = localStorage.getItem("entrevista_id");
    const token = localStorage.getItem("token");

    if (!entrevistaId) {
      setErrorApi("No se encontrÃ³ el ID de la entrevista. Vuelva al paso 1.");
      return;
    }

    if (!token) {
      navigate("/login");
      return;
    }

    setErrorApi("");
    setIsFinalizing(true);
    try {
      const res = await fetch(`${API}/entrevistas/${entrevistaId}/finalizar`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
      });

      if (res.status === 401) {
        localStorage.clear();
        navigate("/login");
        return;
      }

      if (res.status === 409) {
        syncStoredInterview({
          modo: "ver",
          solo_lectura: true,
          solo_lectura_por_estado: true,
          puede_editar: false,
          isEditMode: false,
          isViewMode: true,
          estado_formulario: workflowState.esta_finalizada ? "FINALIZADO" : "GUARDADO",
          workflow: {
            ...workflowState,
            puede_editar: false,
            solo_lectura: true,
            puede_finalizar: false,
          },
        });
        throw new Error("Esta entrevista ya no se puede editar. Es posible que ya haya sido finalizada.");
      }

      if (!res.ok) {
        const e = await res.json();
        throw new Error(e.error || "Error al finalizar");
      }

      syncStoredInterview({
        modo: "ver",
        solo_lectura: true,
        solo_lectura_por_estado: true,
        puede_editar: false,
        isEditMode: false,
        isViewMode: true,
        estado_formulario: "FINALIZADO",
        workflow: {
          estado: "FINALIZADO",
          puede_editar: false,
          solo_lectura: true,
          puede_finalizar: false,
          esta_guardada: true,
          esta_finalizada: true,
        },
      });
      skipDraftPersistenceRef.current = true;
      window.localStorage.removeItem(STEP4_DRAFT_KEY);
      entrevistaStorage.clearAll();
      navigate("/");
    } catch (err) {
      setErrorApi(err.message);
    } finally {
      setIsFinalizing(false);
    }
  };

  return (
    <FormWrapper>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined');
        @keyframes fadeIn  { from { opacity:0; transform:translateY(5px); } to { opacity:1; transform:translateY(0); } }
        @keyframes scaleIn { from { opacity:0; transform:scale(.7); } to { opacity:1; transform:scale(1); } }
        @keyframes checkDraw { from { stroke-dashoffset:50; } to { stroke-dashoffset:0; } }
        @keyframes spin { from { transform:rotate(0deg); } to { transform:rotate(360deg); } }
        select:focus { outline:none; border-color:#51626f; box-shadow:0 0 0 2px rgba(81,98,111,.15); }
        .check-circle { animation: scaleIn .4s cubic-bezier(.34,1.56,.64,1) forwards; }
        .check-path   { stroke-dasharray:50; stroke-dashoffset:50; animation: checkDraw .4s ease .35s forwards; }
        .spinner      { animation: spin .8s linear infinite; }
      `}</style>

      {/* Header */}
      <div className="p-8 pb-4 text-center">
        <h1 className="text-2xl font-bold mb-8" style={{ color: "#2d3547" }}>Entrevista Familiar</h1>
        <Stepper pasoActual={4} />
        {(isStateBlocked || isReviewMode) && (
          <div className="flex flex-col gap-4 bg-amber-50 border border-amber-200 rounded-xl px-5 py-3 mb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-amber-500 text-xl">visibility</span>
            <div className="text-left">
              <p className="text-sm font-semibold text-amber-800">
                {workflowState.esta_finalizada ? "Entrevista finalizada" : isReviewMode || workflowState.esta_guardada ? "Entrevista guardada" : "Modo lectura"}
              </p>
              <p className="text-xs text-amber-600">
                {workflowState.esta_finalizada
                  ? "Esta entrevista ya fue finalizada y no se puede editar."
                  : isReviewMode
                    ? "Los datos ya fueron guardados. Ahora puedes revisarlos antes de finalizar."
                    : "Estás viendo una entrevista previa. El formulario está bloqueado."}
              </p>
            </div>
            </div>
            {workflowState.esta_finalizada && (
              <button type="button" onClick={handleCreateNew}
                className="w-full flex-shrink-0 text-xs font-semibold text-amber-700 border border-amber-300 bg-white hover:bg-amber-100 px-4 py-2 rounded-lg transition-all sm:w-auto">
                Salir y crear nueva
              </button>
            )}
          </div>
        )}
      </div>

      <form ref={formRef} onSubmit={handleSubmit} className="p-8 pt-0 space-y-10">
        <fieldset disabled={isVisualReadOnly || isSaving || isFinalizing} className={"space-y-10 " + (isVisualReadOnly ? "opacity-60 pointer-events-none select-none" : "")}>
          <div className="pt-6 border-t border-slate-200">
            <div className="flex items-center gap-3 mb-6">
              <span className="material-symbols-outlined text-2xl" style={{ color: P }}>help</span>
              <h2 className="text-xl font-semibold text-slate-800">Preguntas Extras</h2>
            </div>

            <div className="space-y-8">

              {/* 20 */}
              <div>
                <RequiredLabel>20. ¿Padece su hijo de alguna condición de salud física o mental? ¿Requiere tratamiento?</RequiredLabel>
                <div className="flex gap-3">
                  {[["Si","Sí"],["No","No"]].map(([val,lbl]) => (
                    <RadioCard key={val} name="condicion_salud" value={val} label={lbl}
                      selected={condicionSalud} onToggle={() => toggle(val, condicionSalud, setCondicionSalud)} />
                  ))}
                </div>
                {condicionSalud === "Si" && (
                  <textarea value={condicionSaludDetalle} onChange={e => setCondicionSaludDetalle(e.target.value)}
                    placeholder="Explique la condición y tratamiento..." className={`mt-4 ${INPUT}`} rows={3} />
                )}
              </div>

              {/* 21 */}
              <div>
                <RequiredLabel>21. ¿Toma su hijo(a) algún medicamento fijo o regularmente?</RequiredLabel>
                <div className="flex flex-wrap gap-3">
                  {[["Si","Sí"],["No","No"],["Tal vez","Tal vez"]].map(([val,lbl]) => (
                    <RadioCard key={val} name="medicamento" value={val} label={lbl}
                      selected={medicamento} onToggle={() => toggle(val, medicamento, setMedicamento)} />
                  ))}
                </div>
                {(medicamento === "Si" || medicamento === "Tal vez") && (
                  <textarea value={medicamentoDetalle} onChange={e => setMedicamentoDetalle(e.target.value)}
                    placeholder="¿Cuál(es)? Dosis y frecuencia si aplica..." className={`mt-4 ${INPUT}`} rows={2} />
                )}
              </div>

              {/* 22 */}
              <div>
                <RequiredLabel>22. ¿Quién supervisa al estudiante durante actividades extraescolares?</RequiredLabel>
                <div className="flex flex-wrap gap-3">
                  {["Madre","Padre","Tutor legal","Madrastra","Padrastro","Otro"].map(val => (
                    <RadioCard key={val} name="supervisor_extraescolar" value={val} label={val}
                      selected={supervisorExtra} onToggle={() => toggle(val, supervisorExtra, setSupervisorExtra)} />
                  ))}
                </div>
                {supervisorExtra === "Otro" && (
                  <div className="mt-4">
                    <label className="block text-xs font-medium text-slate-500 mb-2">Especifique quién supervisa</label>
                    <input type="text" value={supervisorOtroEsp} onChange={e => setSupervisorOtroEsp(e.target.value)}
                      placeholder="Ej: Abuela, tío, hermano mayor..." className={INPUT} />
                  </div>
                )}
              </div>

              {/* 23 */}
              <div>
                <RequiredLabel>23. ¿Alguno de los padres reside fuera del país?</RequiredLabel>
                <div className="flex gap-3">
                  {[["Si","Sí"],["No","No"]].map(([val,lbl]) => (
                    <RadioCard key={val} name="padres_fuera" value={val} label={lbl}
                      selected={padresFuera} onToggle={() => toggle(val, padresFuera, setPadresFuera)} />
                  ))}
                </div>
                {padresFuera === "Si" && (
                  <div className="mt-6 space-y-6">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-3">Especifique cuál:</label>
                      <div className="flex flex-wrap gap-3">
                        {["Madre","Padre","Ambos"].map(val => (
                          <RadioCard key={val} name="padres_fuera_detalle" value={val} label={val}
                            selected={padresFueraDetalle} onToggle={() => toggle(val, padresFueraDetalle, setPadresFueraDetalle)} />
                        ))}
                      </div>
                    </div>
                    {(padresFueraDetalle === "Madre" || padresFueraDetalle === "Ambos") && (
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">País de residencia — Madre</label>
                        <div className="max-w-md space-y-3">
                          <StyledSelect name="pais_madre" value={paisMadre} onChange={e => setPaisMadre(e.target.value)}>
                            <option value="">Seleccione país...</option>
                            {PAISES.filter(p => p !== "Otro").map(p => <option key={p} value={p}>{p}</option>)}
                            <option value="Otro">Otro</option>
                          </StyledSelect>
                          {paisMadre === "Otro" && (
                            <input type="text" value={paisMadreOtro} onChange={e => setPaisMadreOtro(e.target.value)}
                              placeholder="Escriba el país..." className={INPUT} />
                          )}
                        </div>
                      </div>
                    )}
                    {(padresFueraDetalle === "Padre" || padresFueraDetalle === "Ambos") && (
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">País de residencia — Padre</label>
                        <div className="max-w-md space-y-3">
                          <StyledSelect name="pais_padre" value={paisPadre} onChange={e => setPaisPadre(e.target.value)}>
                            <option value="">Seleccione país...</option>
                            {PAISES.filter(p => p !== "Otro").map(p => <option key={p} value={p}>{p}</option>)}
                            <option value="Otro">Otro</option>
                          </StyledSelect>
                          {paisPadre === "Otro" && (
                            <input type="text" value={paisPadreOtro} onChange={e => setPaisPadreOtro(e.target.value)}
                              placeholder="Escriba el país..." className={INPUT} />
                          )}
                        </div>
                      </div>
                    )}
                    <div>
                      <OptionalLabel>Observaciones adicionales</OptionalLabel>
                      <textarea value={obsPadresFuera} onChange={e => setObsPadresFuera(e.target.value)}
                        placeholder="Detalles sobre la situación, tiempo fuera, visitas, etc..." className={INPUT} rows={3} />
                    </div>
                  </div>
                )}
              </div>

              {/* 24 */}
              <div>
                <RequiredLabel>24. La casa en que viven es:</RequiredLabel>
                <div className="flex flex-wrap gap-3">
                  {["Propia","Rentada","Prestada","Otros"].map(val => (
                    <RadioCard key={val} name="tipo_casa" value={val} label={val}
                      selected={tipoCasa} onToggle={() => toggle(val, tipoCasa, setTipoCasa)} />
                  ))}
                </div>
              </div>

              {/* 25 */}
              <div>
                <RequiredLabel>25. Estado de vida de los padres:</RequiredLabel>
                <p className="mt-2 mb-3 text-sm text-slate-500">
                  Esta casilla es para especificar si alg&uacute;n padre falleci&oacute;.
                </p>
                <div className="flex flex-wrap gap-3">
                  {["Ambos viven","Solo vive la madre","Solo vive el padre","Ninguno vive"].map(val => (
                    <RadioCard key={val} name="estado_padres" value={val} label={val}
                      selected={estadoPadres} onToggle={() => toggle(val, estadoPadres, setEstadoPadres)} />
                  ))}
                </div>
              </div>

              {/* 26 */}
              <div>
                <RequiredLabel>26. ¿Con quién convive el estudiante?</RequiredLabel>
                <div className="flex flex-wrap gap-3">
                  {["Con ambos","Solo con la madre","Solo con el padre","No convive con ninguno"].map(val => (
                    <RadioCard key={val} name="convive_padres" value={val} label={val}
                      selected={convivePadres} onToggle={() => toggle(val, convivePadres, setConvivePadres)} />
                  ))}
                </div>
              </div>

              {/* 27 */}
              <div>
                <RequiredLabel>27. ¿Existe alguna de las siguientes figuras en el núcleo familiar?</RequiredLabel>
                <div className="flex flex-wrap gap-3">
                  {["Madrastra","Padrastro","Ambos","Ninguno"].map(val => (
                    <RadioCard key={val} name="figuras_familiares" value={val} label={val}
                      selected={figurasFamiliares} onToggle={() => toggle(val, figurasFamiliares, setFigurasFamiliares)} />
                  ))}
                </div>
              </div>

              {/* 28 */}
              <div>
                <RequiredLabel>28. ¿Tiene algún hermano(a) o exalumno en IPISA?</RequiredLabel>
                <div className="flex gap-3 mb-5">
                  <RadioCard name="hermanos_exalumnos_si_no" value="Si" label="Sí"
                    selected={mostrarHermanos ? "Si" : ""}
                    onToggle={() => {
                      if (isVisualReadOnly) return;
                      if (!mostrarHermanos) { setMostrarHermanos(true); setHermanosNo(false); if (hermanos.length === 0) addHermano(); }
                      else { setMostrarHermanos(false); setHermanos([]); }
                    }} />
                  <RadioCard name="hermanos_exalumnos_si_no" value="No" label="No"
                    selected={hermanosNo && !mostrarHermanos ? "No" : ""}
                    onToggle={() => { if (isVisualReadOnly) return; setMostrarHermanos(false); setHermanos([]); setHermanosNo(p => !p); }} />
                </div>

                {mostrarHermanos && (
                  <div className="space-y-5">
                    {hermanos.map((h, index) => (
                      <div key={index} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
                        <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
                          <h4 className="text-base font-semibold text-slate-800">Persona {index + 1}</h4>
                          {hermanos.length > 1 && (
                            <button type="button" onClick={() => removeHermano(index)}
                              className="flex items-center gap-1.5 text-red-600 hover:bg-red-50 px-3 py-1.5 rounded-md transition-all text-sm font-medium">
                              <span className="material-symbols-outlined text-base">delete</span> Eliminar
                            </button>
                          )}
                        </div>
                        <div className="mb-4">
                          <label className="block text-sm font-medium text-slate-700 mb-3">Tipo</label>
                          <div className="flex flex-wrap gap-3">
                            {TIPOS_HERMANO.map(({ value: t, label: lbl }) => (
                              <div key={t} onClick={() => updateHermano(index, "tipo", h.tipo === t ? "" : t)}
                                className="flex items-center gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all select-none"
                                style={{
                                  borderColor: h.tipo === t ? P : "#cbd5e1",
                                  background:  h.tipo === t ? "rgba(81,98,111,.07)" : "white",
                                  boxShadow:   h.tipo === t ? `inset 0 0 0 1px ${P}` : "none",
                                }}>
                                <div style={{
                                  width: "16px", height: "16px", borderRadius: "50%", flexShrink: 0,
                                  border: `2px solid ${h.tipo === t ? P : "#94a3b8"}`,
                                  display: "flex", alignItems: "center", justifyContent: "center",
                                }}>
                                  {h.tipo === t && <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: P }} />}
                                </div>
                                <span className="text-sm font-semibold" style={{ color: h.tipo === t ? P : "#475569" }}>{lbl}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">Nombre completo</label>
                            <input type="text" value={h.nombre} onChange={e => updateHermano(index, "nombre", e.target.value)}
                              placeholder="Ej: Ana López" className={INPUT} />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">Taller</label>
                            <StyledSelect value={h.taller} onChange={e => updateHermano(index, "taller", e.target.value)}>
                              <option value="">Seleccione taller</option>
                              {TALLERES.map(t => <option key={t} value={t}>{t}</option>)}
                            </StyledSelect>
                          </div>
                          {mostrarParentesco(h.tipo) && (
                            <div>
                              <label className="block text-sm font-medium text-slate-700 mb-1.5">Parentesco con el estudiante</label>
                              <input type="text" value={h.otro_especifico || ""} onChange={e => updateHermano(index, "otro_especifico", e.target.value)}
                                placeholder="Ej: primo, tío, vecino..." className={INPUT} />
                            </div>
                          )}
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">Año de graduación (si aplica)</label>
                            <input type="number" value={h.anio} onChange={e => updateHermano(index, "anio", e.target.value)}
                              placeholder="Ej: 2023" className={INPUT} />
                          </div>
                        </div>
                      </div>
                    ))}
                    <div className="flex justify-center mt-4">
                      <button type="button" onClick={addHermano}
                        className="px-6 py-2.5 rounded-xl border font-medium flex items-center gap-2 text-sm transition-all hover:opacity-80"
                        style={{ background: "rgba(81,98,111,.07)", color: P, borderColor: "rgba(81,98,111,.3)" }}>
                        <span className="material-symbols-outlined text-base">add</span> Agregar otra persona
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 29 */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  29. Valoración de la familia <span className="text-red-500 ml-0.5">*</span>
                </label>
                <div className="max-w-xl">
                  <StyledSelect name="valoracion_familia" value={valoracion} onChange={e => setValoracion(e.target.value)}>
                    <option value="">Seleccione</option>
                    <option value="100">100 – Familias muy necesitadas, viven en situación de pobreza</option>
                    <option value="75">75 – Familias necesitadas pero estables, trabaja solo uno de los padres</option>
                    <option value="50">50 – Familias estables, ambos padres trabajan, son profesionales</option>
                    <option value="25">25 – Familias estables económicamente, ingresos superior a $100,000</option>
                  </StyledSelect>
                </div>
                <p className="mt-2 text-xs text-slate-500">El 100 se le da prioridad y el 25 menos prioridad</p>
              </div>

              {/* Observaciones internas */}
              <div className="pt-6 border-t border-slate-200">
                <div className="flex items-center gap-3 mb-3">
                  <span className="material-symbols-outlined text-xl" style={{ color: P }}>lock</span>
                  <OptionalLabel className="!mb-0">Observaciones internas</OptionalLabel>
                </div>
                <textarea value={obsInternas} onChange={e => setObsInternas(e.target.value)}
                  placeholder="Notas internas del entrevistador (no aparecen en el PDF)..."
                  className={INPUT} rows={4} />
              </div>

            </div>
          </div>
        </fieldset>

        {/* Error de API */}
        {errorApi && !isReviewMode && (
          <div className="mx-auto max-w-lg p-4 rounded-2xl border border-red-100 bg-red-50">
            <p className="text-red-800 text-sm font-semibold text-center">{errorApi}</p>
          </div>
        )}

        {/* Alertas de validación */}
        {alertas.length > 0 && (
          <div id="alertas-validacion" className="mx-auto max-w-lg p-4 rounded-2xl border border-red-100 bg-red-50"
            style={{ animation: "fadeIn .25s ease" }}>
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-red-500 flex items-center justify-center shadow-sm mt-0.5">
                <span className="material-symbols-outlined text-white text-lg">priority_high</span>
              </div>
              <div className="flex-1">
                <p className="text-red-900 text-sm font-bold mb-2">
                  Atención requerida — Falta{alertas.length > 1 ? "n" : ""} {alertas.length} campo{alertas.length > 1 ? "s" : ""} por completar:
                </p>
                <ul className="space-y-1">
                  {alertas.map((a, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-red-700 text-xs">
                      <span className="mt-0.5 w-1.5 h-1.5 rounded-full bg-red-400 flex-shrink-0" />
                      {a}
                    </li>
                  ))}
                </ul>
              </div>
              <button type="button" onClick={() => setAlertas([])} className="text-red-400 hover:text-red-600 transition-colors flex-shrink-0">
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="mt-12 pt-8 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-slate-400 order-2 sm:order-1">Código: P-AD-01-F-04 | Rev. 03</p>
          <div className="flex flex-wrap items-stretch justify-end gap-3 w-full sm:w-auto order-1 sm:order-2">
            <button type="button" onClick={handleBack}
              className="px-8 py-3 rounded-xl font-bold border border-slate-300 text-slate-600 hover:bg-slate-50 active:scale-95 transition-all flex items-center gap-2">
              <span className="material-symbols-outlined text-base">arrow_back</span> Volver atrás
            </button>
            {showExportActions && (
              <button type="button" onClick={handlePrint}
                className="px-8 py-3 rounded-xl font-bold border transition-all flex items-center gap-2 hover:opacity-80"
                style={{ color: P, borderColor: P }}>
                <span className="material-symbols-outlined text-base">print</span> Imprimir
              </button>
            )}
            {showExportActions && (
              <button type="button" onClick={handleSavePdf}
                className="px-8 py-3 rounded-xl font-bold border transition-all flex items-center gap-2 hover:opacity-80"
                style={{ color: P, borderColor: P }}>
                <span className="material-symbols-outlined text-base">picture_as_pdf</span> Guardar PDF
              </button>
            )}
            {showPrimaryAction && (
              <button type="submit" disabled={isSaving}
                className="px-10 py-3 rounded-xl font-bold text-white shadow-lg hover:shadow-xl active:scale-95 transition-all flex items-center gap-2 min-w-[200px] justify-center"
                style={{
                  background: isSaving ? "#7a909c" : P,
                  boxShadow:  isSaving ? "none" : "0 4px 14px rgba(81,98,111,.4)",
                  cursor:     isSaving ? "not-allowed" : "pointer",
                }}>
                {isSaving ? (
                  <>
                    <svg className="spinner" width="18" height="18" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="10" stroke="rgba(255,255,255,.3)" strokeWidth="3" />
                      <path d="M12 2 a10 10 0 0 1 10 10" stroke="white" strokeWidth="3" strokeLinecap="round" />
                    </svg>
                    {`${saveButtonLabel}...`}
                  </>
                ) : (
                  <>{saveButtonLabel} <span className="material-symbols-outlined text-base">save</span></>
                )}
              </button>
            )}
            {showFinalAction && (
              <button type="button" onClick={handleFinalizar} disabled={isFinalizing}
                className="px-10 py-3 rounded-xl font-bold text-white shadow-lg hover:shadow-xl active:scale-95 transition-all flex items-center gap-2 min-w-[200px] justify-center"
                style={{
                  background: isFinalizing ? "#7a909c" : "#2d3547",
                  boxShadow:  isFinalizing ? "none" : "0 4px 14px rgba(45,53,71,.35)",
                  cursor:     isFinalizing ? "not-allowed" : "pointer",
                }}>
                {isFinalizing ? (
                  <>
                    <svg className="spinner" width="18" height="18" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="10" stroke="rgba(255,255,255,.3)" strokeWidth="3" />
                      <path d="M12 2 a10 10 0 0 1 10 10" stroke="white" strokeWidth="3" strokeLinecap="round" />
                    </svg>
                    Finalizando...
                  </>
                ) : (
                  <>{finalActionLabel || "Finalizar"} <span className="material-symbols-outlined text-base">task_alt</span></>
                )}
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Modal éxito */}
      {showSuccess && (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm z-50 px-4"
          style={{ animation: "fadeIn .2s ease" }}>
          <div className="bg-white p-8 rounded-2xl shadow-2xl max-w-sm w-full text-center border border-emerald-100"
            style={{ animation: "scaleIn .35s cubic-bezier(.34,1.56,.64,1)" }}>
            <div className="check-circle w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-5 bg-emerald-100">
              <span className="material-symbols-outlined text-emerald-600 text-5xl">check_circle</span>
            </div>
            <h3 className="text-xl font-bold text-slate-800 mb-2">Datos guardados</h3>
            <p className="text-sm text-slate-600 mb-6">{successFeedbackMessage}</p>
            <p className="text-xs text-slate-500 mb-6">
              Ya puedes imprimir, guardar el PDF y el botón principal cambió a <span className="font-semibold text-slate-700">Finalizar</span>.
            </p>
            <button type="button" onClick={closeSuccess}
              className="text-white px-10 py-3 rounded-xl font-bold hover:opacity-90 transition-all w-full"
              style={{ background: P }}>
              Continuar
            </button>
          </div>
        </div>
      )}

      {false && showSuccess && (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm z-50"
          style={{ animation: "fadeIn .2s ease" }}>
          <div className="bg-white p-8 rounded-2xl shadow-2xl max-w-sm w-full text-center border border-slate-200"
            style={{ animation: "scaleIn .35s cubic-bezier(.34,1.56,.64,1)" }}>
            <div className="check-circle w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-5"
              style={{ background: "rgba(81,98,111,.1)" }}>
              <svg width="44" height="44" viewBox="0 0 44 44" fill="none">
                <circle cx="22" cy="22" r="20" stroke="#51626f" strokeWidth="2.5" opacity="0.3" />
                <path className="check-path" d="M12 22 L19 29 L32 15" stroke="#51626f" strokeWidth="3"
                  strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </svg>
            </div>
            <h3 className="text-xl font-bold text-slate-800 mb-2">{isEditMode ? "¡Entrevista actualizada!" : "¡Entrevista guardada!"}</h3>
            <p className="text-sm text-slate-500 mb-6">
              {isEditMode
                ? "La entrevista fue guardada correctamente."
                : "La entrevista quedó en modo solo lectura. Puede revisarla, imprimirla o finalizarla."}
            </p>
            <button onClick={closeSuccess}
              className="text-white px-10 py-3 rounded-xl font-bold hover:opacity-90 transition-all w-full"
              style={{ background: P }}>
              {isEditMode ? "Seguir editando" : "Continuar revisando"}
            </button>
          </div>
        </div>
      )}

      {/* Modal imprimir */}
      {showPrintConfirm && (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm z-50">
          <div className="bg-white p-7 rounded-2xl shadow-2xl max-w-sm w-full text-center border border-slate-200">
            <h3 className="text-xl font-semibold text-slate-800 mb-6">¿Desea imprimir la entrevista?</h3>
            <div className="flex justify-center gap-4">
              <button onClick={confirmPrint} className="text-white px-8 py-3 rounded-xl font-bold hover:opacity-90 transition-all"
                style={{ background: P }}>Sí</button>
              <button onClick={() => setShowPrintConfirm(false)}
                className="border border-slate-300 text-slate-700 px-8 py-3 rounded-xl font-bold hover:bg-slate-50 transition-all">No</button>
            </div>
          </div>
        </div>
      )}

      <style>{`@media print { .no-print { display: none !important; } }`}</style>
    </FormWrapper>
  );
}
