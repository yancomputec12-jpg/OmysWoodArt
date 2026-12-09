// Conversión de medidas: la base de datos guarda cm y kg (lo usa el cálculo de envío),
// pero en la página y el admin se muestran/escriben en PIES y PULGADAS, y el peso en LIBRAS.
const CM_PER_INCH = 2.54;
const LB_PER_KG = 2.20462;

// Pulgadas totales redondeadas a la media pulgada más cercana
function totalInches(cm) {
  const n = Number(cm);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round((n / CM_PER_INCH) * 2) / 2;
}

// { ft, inch } a partir de cm (ej. 187.96 cm -> { ft: 6, inch: 2 })
export function cmToFtIn(cm) {
  const inches = totalInches(cm);
  return { ft: Math.floor(inches / 12), inch: Math.round((inches % 12) * 2) / 2 };
}

// cm a partir de pies y pulgadas (vacío = 0)
export function ftInToCm(ft, inch) {
  const f = Number(ft) || 0;
  const i = Number(inch) || 0;
  const total = f * 12 + i;
  return total > 0 ? Math.round(total * CM_PER_INCH * 100) / 100 : null;
}

// Texto: 6' 2"  ·  6'  ·  10"  (vacío si no hay medida)
export function formatFtIn(cm) {
  const inches = totalInches(cm);
  if (!inches) return '';
  const { ft, inch } = cmToFtIn(cm);
  if (!ft) return `${inch}"`;
  return inch ? `${ft}' ${inch}"` : `${ft}'`;
}

export function kgToLb(kg) {
  const n = Number(kg);
  return Number.isFinite(n) && n > 0 ? Math.round(n * LB_PER_KG) : 0;
}

export function lbToKg(lb) {
  const n = Number(lb);
  return Number.isFinite(n) && n > 0 ? Math.round((n / LB_PER_KG) * 100) / 100 : null;
}
