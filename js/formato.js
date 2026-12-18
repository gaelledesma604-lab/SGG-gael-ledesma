const sufijosMonto = [
  "", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc",
  "Ud", "Dd", "Td", "Qad", "Qid", "Sxd", "Spd", "Ocd", "Nod", "Vg"
];

function formatearMonto(monto) {
  const valor = Number(monto);
  if (!Number.isFinite(valor)) return `$${String(valor)}`;

  const formato = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  if (Math.abs(valor) < 1_000_000) {
    return `$${formato.format(valor)}`;
  }

  let reducido = Math.abs(valor);
  let indiceSufijo = 0;
  while (reducido >= 1_000) {
    reducido /= 1_000;
    indiceSufijo += 1;
  }

  if (reducido >= 999.995) {
    reducido /= 1_000;
    indiceSufijo += 1;
  }

  const signo = valor < 0 ? "-" : "";
  const numero = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(reducido);
  const sufijo = sufijosMonto[indiceSufijo] || `e${indiceSufijo * 3}`;
  return `$${signo}${numero}${sufijo}`;
}
