const STATUS_LABELS: Record<string, string> = {
  ongoing: "En curso",
  completed: "Completada",
  hiatus: "En pausa",
  cancelled: "Cancelada",
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status.toLowerCase()] ?? "Sin estado";
}

export function chapterLabel(slug: string): string {
  const match = /^chapter[-_](\d+)$/i.exec(slug);
  const digits = match?.[1];
  if (!digits) return slug;
  return `Capítulo ${Number(digits)}`;
}

export function pageCountLabel(count: number): string {
  return count === 1 ? "1 página" : `${count} páginas`;
}

export function chapterCountLabel(count: number): string {
  return count === 1 ? "1 capítulo" : `${count} capítulos`;
}

export function seriesCountLabel(count: number): string {
  return count === 1 ? "1 serie" : `${count} series`;
}
