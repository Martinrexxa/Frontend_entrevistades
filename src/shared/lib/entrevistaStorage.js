const KEY = "entrevista";
const KEY_MODO = "entrevista_modo_lectura";
const STEP4_DRAFT_KEY = "entrevista_step4_draft";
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

const WORKFLOW_DEFAULTS = {
  estado: "EN_PROCESO",
  puede_editar: true,
  solo_lectura: false,
  puede_finalizar: false,
  esta_guardada: false,
  esta_finalizada: false,
};

function debugStep4Storage(event, payload = {}) {
  try {
    console.log("[Step4Debug][storage]", event, payload);
  } catch {
    // Ignoramos errores de consola.
  }
}

function normalizeWorkflow(data = {}) {
  const estado = data.estado_formulario || data.workflow?.estado || "EN_PROCESO";
  const baseByEstado = {
    EN_PROCESO: {
      estado: "EN_PROCESO",
      puede_editar: true,
      solo_lectura: false,
      puede_finalizar: false,
      esta_guardada: false,
      esta_finalizada: false,
    },
    GUARDADO: {
      estado: "GUARDADO",
      puede_editar: false,
      solo_lectura: true,
      puede_finalizar: true,
      esta_guardada: true,
      esta_finalizada: false,
    },
    FINALIZADO: {
      estado: "FINALIZADO",
      puede_editar: false,
      solo_lectura: true,
      puede_finalizar: false,
      esta_guardada: true,
      esta_finalizada: true,
    },
  };

  const workflow = {
    ...WORKFLOW_DEFAULTS,
    ...(baseByEstado[estado] || baseByEstado.EN_PROCESO),
    ...(data.workflow || {}),
    estado,
  };

  return {
    estado_formulario: estado,
    workflow,
  };
}

function pickFirstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null);
}

function extractStep4Draft(data = {}) {
  return STEP4_DRAFT_FIELDS.reduce((draft, field) => {
    if (data?.[field] !== undefined) {
      draft[field] = data[field];
    }
    return draft;
  }, {});
}

function getInterviewId(data = {}) {
  return String(data?.entrevistaId || data?.id || localStorage.getItem("entrevista_id") || "");
}

function getStep4DraftStorageKey(entrevistaId = "") {
  const normalizedId = String(entrevistaId || "").trim();
  return normalizedId ? `${STEP4_DRAFT_KEY}:${normalizedId}` : "";
}

function removeAllStep4DraftKeys() {
  const keysToRemove = [];

  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key === STEP4_DRAFT_KEY || key?.startsWith(`${STEP4_DRAFT_KEY}:`)) {
      keysToRemove.push(key);
    }
  }

  keysToRemove.forEach((key) => localStorage.removeItem(key));
}

function hasMeaningfulHermanoDraft(items = []) {
  return items.some((item) => (
    Boolean(item?.nombre?.trim?.())
    || Boolean(item?.anio?.toString?.().trim?.())
    || Boolean(item?.taller?.trim?.())
    || Boolean(item?.otro_especifico?.trim?.())
  ));
}

function hasMeaningfulStep4Value(field, value) {
  if (field === "hermanos") {
    return Array.isArray(value) && hasMeaningfulHermanoDraft(value);
  }

  if (value == null) return false;
  return String(value).trim() !== "";
}

function preserveStep4Draft(previous = {}, incoming = {}) {
  const previousId = String(previous?.entrevistaId || previous?.id || localStorage.getItem("entrevista_id") || "");
  const incomingId = String(incoming?.entrevistaId || incoming?.id || localStorage.getItem("entrevista_id") || "");
  const nextWorkflow = normalizeWorkflow({
    ...previous,
    ...incoming,
    workflow: {
      ...(previous?.workflow || {}),
      ...(incoming?.workflow || {}),
    },
  }).workflow;

  const belongsToSameInterview = Boolean(
    previousId
    && incomingId
    && previousId === incomingId
  );

  if (!belongsToSameInterview || nextWorkflow.estado !== "EN_PROCESO") {
    return incoming;
  }

  const previousDraft = {
    ...extractStep4Draft(previous),
    ...extractStep4Draft(previous?.pagina4 || {}),
  };
  const incomingDraft = {
    ...extractStep4Draft(incoming),
    ...extractStep4Draft(incoming?.pagina4 || {}),
  };
  const preservedDraft = {};

  STEP4_DRAFT_FIELDS.forEach((field) => {
    const previousValue = previousDraft[field];
    const incomingValue = incomingDraft[field];

    if (!hasMeaningfulStep4Value(field, incomingValue) && hasMeaningfulStep4Value(field, previousValue)) {
      preservedDraft[field] = previousValue;
    }
  });

  if (Object.keys(preservedDraft).length === 0) {
    return incoming;
  }

  return {
    ...incoming,
    ...preservedDraft,
    pagina4: {
      ...(incoming?.pagina4 || {}),
      ...preservedDraft,
    },
  };
}

function mergeStep4Draft(data = {}) {
  try {
    const currentInterviewId = getInterviewId(data);

    if (!currentInterviewId) {
      localStorage.removeItem(STEP4_DRAFT_KEY);
      return data;
    }

    const draftStorageKey = getStep4DraftStorageKey(currentInterviewId);
    if (!draftStorageKey) {
      return data;
    }

    const rawDraft = localStorage.getItem(draftStorageKey);
    const parsedDraft = rawDraft ? JSON.parse(rawDraft) : {};
    const draftInterviewId = String(parsedDraft?.entrevistaId || "");

    debugStep4Storage("mergeStep4Draft:start", {
      currentInterviewId,
      draftInterviewId,
      hasRawDraft: Boolean(rawDraft),
      rawDraftKeys: parsedDraft && typeof parsedDraft === "object" ? Object.keys(parsedDraft) : [],
    });

    if (!parsedDraft || typeof parsedDraft !== "object") {
      return data;
    }

    if (!draftInterviewId || !currentInterviewId || draftInterviewId !== currentInterviewId) {
      debugStep4Storage("mergeStep4Draft:skip", {
        currentInterviewId,
        draftInterviewId,
      });
      return data;
    }

    debugStep4Storage("mergeStep4Draft:apply", {
      currentInterviewId,
      fields: Object.keys(extractStep4Draft(parsedDraft)),
    });

    return {
      ...data,
      ...extractStep4Draft(parsedDraft),
      pagina4: {
        ...(data?.pagina4 || {}),
        ...extractStep4Draft(parsedDraft),
      },
    };
  } catch {
    localStorage.removeItem(STEP4_DRAFT_KEY);
    return data;
  }
}

function persistStep4Draft(data = {}) {
  const workflow = normalizeWorkflow(data).workflow;
  const interviewId = getInterviewId(data);
  const draftStorageKey = getStep4DraftStorageKey(interviewId);

  if (!interviewId || !draftStorageKey) {
    localStorage.removeItem(STEP4_DRAFT_KEY);
    return;
  }

  if (workflow.estado === "GUARDADO" || workflow.estado === "FINALIZADO") {
    debugStep4Storage("persistStep4Draft:clear", {
      interviewId,
      workflowState: workflow.estado,
    });
    localStorage.removeItem(STEP4_DRAFT_KEY);
    localStorage.removeItem(draftStorageKey);
    return;
  }

  const draft = extractStep4Draft(data);
  const hasMeaningfulDraft = Object.entries(draft).some(([field, value]) => (
    hasMeaningfulStep4Value(field, value)
  ));

  if (Object.keys(draft).length === 0 || !hasMeaningfulDraft) {
    debugStep4Storage("persistStep4Draft:skip-empty", {
      interviewId,
      workflowState: workflow.estado,
      fields: Object.keys(draft),
    });
    return;
  }

  debugStep4Storage("persistStep4Draft:save", {
    interviewId,
    workflowState: workflow.estado,
    fields: Object.keys(draft),
  });

  localStorage.setItem(draftStorageKey, JSON.stringify({
    entrevistaId: interviewId,
    ...draft,
  }));
}

function collectUiSources(data = {}) {
  return [
    data,
    data?.pagina1,
    data?.pagina2,
    data?.pagina3,
    data?.pagina4,
  ].filter(Boolean);
}

function normalizeUiMode(data = {}) {
  const sources = collectUiSources(data);
  const modo = pickFirstDefined(...sources.map((source) => source?.modo));
  const soloLectura = pickFirstDefined(...sources.map((source) => source?.solo_lectura));
  const isEditModeFlag = pickFirstDefined(...sources.map((source) => source?.isEditMode));
  const isViewModeFlag = pickFirstDefined(...sources.map((source) => source?.isViewMode));
  const soloLecturaPorEstado = pickFirstDefined(...sources.map((source) => source?.solo_lectura_por_estado));
  const puedeEditar = pickFirstDefined(...sources.map((source) => source?.puede_editar));
  const isEditable = pickFirstDefined(...sources.map((source) => source?.isEditable));
  const esEdicion = pickFirstDefined(...sources.map((source) => source?.es_edicion));
  const esVisualizacion = pickFirstDefined(...sources.map((source) => source?.es_visualizacion));
  const workflow = normalizeWorkflow(data).workflow;
  const hasPersistedInterview = Boolean(
    data?.entrevistaId
    || data?.id
    || data?.formulario
    || data?.nombres
    || data?.apellidos
    || data?.pagina1
    || data?.pagina2
    || data?.pagina3
    || data?.pagina4
  );

  const hasEditableSignal =
    modo === "editar"
    || esEdicion === true
    || isEditModeFlag === true
    || soloLectura === false
    || puedeEditar === true
    || isEditable === true
    || (workflow.estado === "GUARDADO" && workflow.esta_finalizada !== true);

  const hasViewSignal =
    modo === "ver"
    || esVisualizacion === true
    || isViewModeFlag === true
    || soloLectura === true
    || workflow.estado === "FINALIZADO";

  const mode =
    workflow.estado === "GUARDADO"
      ? "view"
      : hasEditableSignal && hasPersistedInterview
      ? "edit"
      : hasViewSignal
        ? "view"
        : "create";

  return {
    rawMode: modo ?? "",
    mode,
    isEditMode: mode === "edit",
    isViewMode: mode === "view",
    isReadOnly: mode === "view",
    isStateLocked: soloLecturaPorEstado === true || puedeEditar === false || isEditable === false,
    solo_lectura: soloLectura,
    solo_lectura_por_estado: soloLecturaPorEstado,
    puede_editar: puedeEditar,
    isEditable,
    es_edicion: esEdicion,
    es_visualizacion: esVisualizacion,
    isEditModeFlag,
    isViewModeFlag,
  };
}

function syncModoLectura(data) {
  if (normalizeUiMode(data).isReadOnly) {
    localStorage.setItem(KEY_MODO, "true");
  } else {
    localStorage.removeItem(KEY_MODO);
  }
}

function normalizeFormMode(data = {}) {
  if (data.form_mode) return data.form_mode;
  return normalizeUiMode(data).mode;
}

function isBackendSavedForReview(data = {}) {
  return (
    data?.estado_formulario === "GUARDADO"
    && data?.workflow?.estado === "GUARDADO"
    && data?.workflow?.puede_finalizar === true
    && data?.workflow?.esta_guardada === true
  );
}

function isBackendFinalized(data = {}) {
  return (
    data?.estado_formulario === "FINALIZADO"
    && data?.workflow?.estado === "FINALIZADO"
    && data?.workflow?.esta_finalizada === true
  );
}

function clearTransientReviewState(data = {}) {
  return {
    ...data,
    success: false,
    saved: false,
    guardado_exitoso: false,
    message: "",
    mensaje: "",
    notification: {
      ...(data?.notification || {}),
      visible: false,
      message: "",
      text: "",
    },
    toast: {
      ...(data?.toast || {}),
      visible: false,
      message: "",
      text: "",
    },
    banner: {
      ...(data?.banner || {}),
      visible: false,
      message: "",
      text: "",
    },
  };
}

export const entrevistaStorage = {
  get() {
    try {
      const raw = localStorage.getItem(KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const withStep4Draft = mergeStep4Draft(parsed);
      return {
        ...withStep4Draft,
        ...normalizeWorkflow(withStep4Draft),
        ui_mode: normalizeUiMode(withStep4Draft),
        form_mode: normalizeFormMode(withStep4Draft),
      };
    } catch {
      return {};
    }
  },
  set(data) {
    const current = this.get();
    const preservedData = preserveStep4Draft(current, data);
    const next = {
      ...preservedData,
      ...normalizeWorkflow(preservedData),
      ui_mode: normalizeUiMode(preservedData),
      form_mode: normalizeFormMode(preservedData),
    };
    localStorage.setItem(KEY, JSON.stringify(next));
    persistStep4Draft(next);
    syncModoLectura(next);
    return next;
  },
  merge(patch) {
    this.set({ ...this.get(), ...patch });
  },
  clear() {
    localStorage.removeItem(KEY);
    removeAllStep4DraftKeys();
  },
  clearAll() {
    localStorage.removeItem(KEY);
    localStorage.removeItem(KEY_MODO);
    removeAllStep4DraftKeys();
    localStorage.removeItem("entrevista_id");
  },

  normalizeWorkflow,
  normalizeUiMode,
  normalizeFormMode,
  isBackendSavedForReview,
  isBackendFinalized,
  clearTransientReviewState,
  getWorkflow(data = this.get()) {
    return normalizeWorkflow(data).workflow;
  },
  getFormMode(data = this.get()) {
    return normalizeFormMode(data);
  },
  getUiMode(data = this.get()) {
    return normalizeUiMode(data);
  },
  isModoLectura() {
    const data = this.get();
    const isReadOnly = this.getUiMode(data).isReadOnly || this.isBackendFinalized(data);

    if (!isReadOnly && localStorage.getItem(KEY_MODO) === "true") {
      localStorage.removeItem(KEY_MODO);
    }

    return isReadOnly;
  },
  setModoLectura(value) {
    if (value) localStorage.setItem(KEY_MODO, "true");
    else localStorage.removeItem(KEY_MODO);
  },
  setWorkflow(data) {
    const next = {
      ...this.get(),
      ...data,
      ...normalizeWorkflow(data),
      ui_mode: normalizeUiMode({ ...this.get(), ...data }),
      form_mode: normalizeFormMode({ ...this.get(), ...data }),
    };
    localStorage.setItem(KEY, JSON.stringify(next));
    syncModoLectura(next);
    return next;
  },

  /** Busca entrevistas en localStorage por nombre/apellido */
  buscar(texto) {
    if (!texto.trim()) return [];
    const resultados = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      try {
        const item = JSON.parse(localStorage.getItem(key));
        if (item && (item.nombres || item.apellidos)) {
          const nombreCompleto = `${item.nombres || ""} ${item.apellidos || ""}`.toLowerCase();
          if (nombreCompleto.includes(texto.toLowerCase())) {
            resultados.push({ key, data: item });
          }
        }
      } catch (_) {}
    }
    return resultados;
  },
};
