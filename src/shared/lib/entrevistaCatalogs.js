export function normalizeCatalogText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function pickFirstFilled(...values) {
  return values.find((value) => value !== undefined && value !== null && String(value).trim() !== "") || "";
}

function createOptionNormalizer(options = []) {
  const aliases = new Map();

  options.forEach((option) => {
    [option.value, option.label, ...(option.aliases || [])].forEach((candidate) => {
      const key = normalizeCatalogText(candidate);
      if (key) aliases.set(key, option.value);
    });
  });

  return (value) => {
    const key = normalizeCatalogText(value);
    if (!key) return "";
    return aliases.get(key) || String(value);
  };
}

export function getOptionLabel(options = [], value, fallback = "") {
  const normalizedValue = normalizeCatalogText(value);
  if (!normalizedValue) return fallback;

  const match = options.find((option) => normalizeCatalogText(option.value) === normalizedValue);
  return match?.label || fallback || String(value);
}

export const SEXO_OPTIONS = [
  { value: "M", label: "Masculino", aliases: ["m"] },
  { value: "F", label: "Femenino", aliases: ["f"] },
];

export const NIVEL_ACADEMICO_OPTIONS = [
  { value: "primaria", label: "Educaci\u00F3n primaria" },
  { value: "bachillerato", label: "Bachillerato" },
  { value: "bachiller_tecnico", label: "Bachiller T\u00E9cnico", aliases: ["bachiller tecnico"] },
  { value: "tecnico", label: "T\u00E9cnico", aliases: ["t\u00E9cnico", "tecnico medio"] },
  { value: "universitario", label: "Universitario" },
  { value: "licenciatura", label: "Licenciatura" },
  { value: "maestria", label: "Maestr\u00EDa", aliases: ["maestria"] },
  { value: "ingenieria", label: "Ingenier\u00EDa", aliases: ["ingenieria"] },
  { value: "doctorado", label: "Doctorado" },
  { value: "otros", label: "Otros", aliases: ["otro"] },
  { value: "ninguno", label: "Ninguno / No aplica", aliases: ["ninguna", "no aplica"] },
];

export const ESTADO_ESTUDIO_OPTIONS = [
  { value: "completado", label: "Completado" },
  { value: "en_proceso", label: "En proceso", aliases: ["en proceso"] },
  { value: "incompleto", label: "Incompleto" },
];

export const PARENTESCO_OPTIONS = [
  { value: "madre", label: "Madre" },
  { value: "padre", label: "Padre" },
  { value: "madrastra", label: "Madrastra" },
  { value: "padrastro", label: "Padrastro" },
  { value: "tutor", label: "Tutor Legal", aliases: ["tutor legal"] },
  { value: "otro", label: "Otro" },
];

export const VINCULACION_OPTIONS = [
  { value: "oratorio", label: "Oratorio" },
  { value: "centro", label: "Centro Juvenil", aliases: ["centro juvenil"] },
  { value: "cooperador", label: "SSCC", aliases: ["salesiano cooperador", "sscc / salesiano cooperador", "sscc"] },
  { value: "traslado", label: "Traslado" },
  { value: "exalumno", label: "Exalumno" },
];

export const DUENOS_TELEFONO_OPTIONS = [
  { value: "Madre", label: "Madre", aliases: ["madre"] },
  { value: "Padre", label: "Padre", aliases: ["padre"] },
  { value: "Tutor legal", label: "Tutor legal", aliases: ["tutor", "tutor legal"] },
  { value: "Madrastra", label: "Madrastra", aliases: ["madrastra"] },
  { value: "Padrastro", label: "Padrastro", aliases: ["padrastro"] },
  { value: "Casa", label: "Casa", aliases: ["casa"] },
];

export const TALLER_OPTIONS = [
  { value: "INFO", label: "INFO" },
  { value: "GAT", label: "GAT" },
  { value: "CYP", label: "CYP" },
  { value: "EBA", label: "EBA" },
  { value: "MECA", label: "MECA" },
  { value: "AUTO", label: "AUTO" },
  { value: "ELDAD", label: "ELDAD" },
  { value: "ELCA", label: "ELCA" },
];

export const normalizeSexoValue = createOptionNormalizer(SEXO_OPTIONS);
export const normalizeNivelAcademicoValue = createOptionNormalizer(NIVEL_ACADEMICO_OPTIONS);
export const normalizeEstadoEstudioValue = createOptionNormalizer(ESTADO_ESTUDIO_OPTIONS);
export const normalizeParentescoValue = createOptionNormalizer(PARENTESCO_OPTIONS);
export const normalizeVinculacionValue = createOptionNormalizer(VINCULACION_OPTIONS);
export const normalizeTelefonoOwnerValue = createOptionNormalizer(DUENOS_TELEFONO_OPTIONS);
export const normalizeTallerValue = createOptionNormalizer(TALLER_OPTIONS);
