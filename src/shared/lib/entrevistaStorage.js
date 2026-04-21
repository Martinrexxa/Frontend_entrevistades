const KEY = "entrevista";
const KEY_MODO = "entrevista_modo_lectura";

const WORKFLOW_DEFAULTS = {
  estado: "EN_PROCESO",
  puede_editar: true,
  solo_lectura: false,
  puede_finalizar: false,
  esta_guardada: false,
  esta_finalizada: false,
};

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
      return {
        ...parsed,
        ...normalizeWorkflow(parsed),
        ui_mode: normalizeUiMode(parsed),
        form_mode: normalizeFormMode(parsed),
      };
    } catch {
      return {};
    }
  },
  set(data) {
    const next = {
      ...data,
      ...normalizeWorkflow(data),
      ui_mode: normalizeUiMode(data),
      form_mode: normalizeFormMode(data),
    };
    localStorage.setItem(KEY, JSON.stringify(next));
    syncModoLectura(next);
    return next;
  },
  merge(patch) {
    this.set({ ...this.get(), ...patch });
  },
  clear() {
    localStorage.removeItem(KEY);
  },
  clearAll() {
    localStorage.removeItem(KEY);
    localStorage.removeItem(KEY_MODO);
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
