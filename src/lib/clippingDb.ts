import { supabase } from "@/lib/supabase";
import type { Impact, PressRecull } from "@/lib/model";
import { ordenaReculls } from "@/lib/periode";

/* eslint-disable @typescript-eslint/no-explicit-any */

function dbToImpact(row: any): Impact {
  return {
    id: row.id,
    recullId: row.recull_id,
    recull: row.press_reculls?.title ?? "Recull importat",
    pdfPageStart: row.pdf_page_start,
    pdfPageEnd: row.pdf_page_end ?? undefined,
    mediaType: row.media_type,
    mediaName: row.media_name ?? "",
    title: row.title ?? "",
    publishedAt: row.published_at ?? "",
    author: row.author ?? undefined,
    section: row.section ?? undefined,
    country: row.country ?? undefined,
    pageNumber: row.page_number ?? undefined,
    frequency: row.frequency ?? undefined,
    diffusion: row.diffusion ?? undefined,
    ots: row.ots ?? undefined,
    ave: row.ave ?? undefined,
    area: row.area ?? undefined,
    url: row.url ?? undefined,
    audienceDaily: row.audience_daily ?? undefined,
    audienceMonthly: row.audience_monthly ?? undefined,
    economicDaily: row.economic_daily ?? undefined,
    economicMonthly: row.economic_monthly ?? undefined,
    campaign: row.campaign ?? "",
    topic: row.topic ?? "",
    territory: row.territory ?? "",
    language: row.language ?? "",
    importance: row.importance ?? "mitjana",
    status: row.status ?? "pendent",
    notes: row.notes ?? "",
    summary: row.summary ?? "",
    pageImage: row.page_image_url ?? undefined,
    sourceDomain: row.source_domain ?? undefined,
    amd: row.amd ?? undefined,
    tmu: row.tmu ?? undefined,
    detectedLinks: row.detected_links ?? [],
    extractedText: row.extracted_text ?? "",
    createdAt: row.created_at ?? undefined,
  };
}

const CAMPS_DB: Record<string, string> = {
  recullId: "recull_id",
  pdfPageStart: "pdf_page_start",
  pdfPageEnd: "pdf_page_end",
  mediaType: "media_type",
  mediaName: "media_name",
  publishedAt: "published_at",
  pageNumber: "page_number",
  audienceDaily: "audience_daily",
  audienceMonthly: "audience_monthly",
  economicDaily: "economic_daily",
  economicMonthly: "economic_monthly",
  pageImage: "page_image_url",
  sourceDomain: "source_domain",
  detectedLinks: "detected_links",
  extractedText: "extracted_text",
};

/** Converteix camps de l'app (camelCase) a columnes de la base de dades. */
export function campsADb(fields: Partial<Impact>) {
  const db: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (key === "id" || key === "recull" || key === "createdAt") continue;
    db[CAMPS_DB[key] ?? key] = value === undefined ? null : value;
  }
  return db;
}

export async function fetchImpactsFromSupabase(): Promise<Impact[]> {
  const pageSize = 1000;
  let from = 0;
  const rows: any[] = [];

  while (true) {
    const { data, error } = await supabase
      .from("press_impacts")
      .select(`*, press_reculls(title)`)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
    from += pageSize;
  }

  const unics = new Map<string, any>();
  for (const row of rows) if (row?.id) unics.set(row.id, row);
  return Array.from(unics.values()).map(dbToImpact);
}

export async function fetchRecullsFromSupabase(): Promise<PressRecull[]> {
  const { data, error } = await supabase
    .from("press_reculls")
    .select("id, title, period_start, period_end, pdf_file_url, total_pages, status, created_at")
    .order("created_at", { ascending: false });

  if (error) throw error;

  const reculls: PressRecull[] = (data ?? []).map((recull: any) => ({
    id: recull.id,
    title: recull.title,
    periodStart: recull.period_start,
    periodEnd: recull.period_end,
    pdfFileUrl: recull.pdf_file_url,
    totalPages: recull.total_pages,
    status: recull.status,
    createdAt: recull.created_at,
  }));

  // Ordenats pel període que cobreixen (les dates del títol), del més recent al més antic.
  return ordenaReculls(reculls);
}

/** Desa canvis d'una notícia (camps en camelCase). */
export async function updateImpactInSupabase(id: string, fields: Partial<Impact>) {
  const { error } = await supabase
    .from("press_impacts")
    .update({ ...campsADb(fields), updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw error;
}

/** Desa canvis d'una notícia (columnes de la base de dades). */
export async function updateImpactRow(id: string, row: Record<string, unknown>) {
  const { error } = await supabase
    .from("press_impacts")
    .update({ ...row, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw error;
}

export async function insertImpactRows(rows: Record<string, unknown>[]) {
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase.from("press_impacts").insert(rows.slice(i, i + 200));
    if (error) throw error;
  }
}

export async function uploadPdfRecullToSupabase(file: File, title: string) {
  const safeName = file.name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replaceAll(" ", "-")
    .replace(/[^a-z0-9._-]/g, "");

  const path = `reculls/${Date.now()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from("press-pdfs")
    .upload(path, file, { contentType: "application/pdf", upsert: false });

  if (uploadError) throw uploadError;

  const { data: publicUrlData } = supabase.storage.from("press-pdfs").getPublicUrl(path);

  const { data: recull, error: recullError } = await supabase
    .from("press_reculls")
    .insert({ title, pdf_file_url: publicUrlData.publicUrl, status: "pdf_pujat" })
    .select("id, title, pdf_file_url")
    .single();

  if (recullError) throw recullError;

  return recull as { id: string; title: string; pdf_file_url: string };
}

export async function updateRecullAfterProcessing(recullId: string, fields: { totalPages?: number; status?: string }) {
  const { error } = await supabase
    .from("press_reculls")
    .update({ total_pages: fields.totalPages ?? null, status: fields.status ?? "processat" })
    .eq("id", recullId);

  if (error) throw error;
}

function storagePathFromPublicUrl(publicUrl: string | null | undefined, bucket: string) {
  if (!publicUrl) return null;

  try {
    const url = new URL(publicUrl);
    const marker = `/storage/v1/object/public/${bucket}/`;
    const index = url.pathname.indexOf(marker);
    if (index === -1) return null;
    return decodeURIComponent(url.pathname.slice(index + marker.length));
  } catch {
    return null;
  }
}

async function removeStorageFolder(bucket: string, folder: string) {
  const { data, error } = await supabase.storage.from(bucket).list(folder, { limit: 1000 });

  if (error) {
    console.warn(`No s'ha pogut llistar ${bucket}/${folder}`, error);
    return 0;
  }

  const paths = (data ?? []).filter((item) => item.name).map((item) => `${folder}/${item.name}`);
  if (paths.length === 0) return 0;

  const { error: removeError } = await supabase.storage.from(bucket).remove(paths);
  if (removeError) throw removeError;

  return paths.length;
}

export async function deleteRecullFromSupabase(recullId: string) {
  const { data: recull, error: recullError } = await supabase
    .from("press_reculls")
    .select("id, pdf_file_url")
    .eq("id", recullId)
    .maybeSingle();

  if (recullError) throw recullError;

  const pdfPath = storagePathFromPublicUrl(recull?.pdf_file_url, "press-pdfs");

  if (pdfPath) {
    const { error } = await supabase.storage.from("press-pdfs").remove([pdfPath]);
    if (error) console.warn("No s'ha pogut eliminar el PDF principal", error);
  }

  await removeStorageFolder("press-pdfs", `reculls/${recullId}`);
  await removeStorageFolder("press-page-images", `reculls/${recullId}`);

  const { error: impactsDeleteError } = await supabase.from("press_impacts").delete().eq("recull_id", recullId);
  if (impactsDeleteError) throw impactsDeleteError;

  const { data: deletedReculls, error: deleteError } = await supabase
    .from("press_reculls")
    .delete()
    .eq("id", recullId)
    .select("id");

  if (deleteError) throw deleteError;

  if (!deletedReculls || deletedReculls.length === 0) {
    throw new Error("No s'ha eliminat cap recull. Pot ser un problema de permisos a Supabase.");
  }

  return deletedReculls[0];
}

/**
 * Uneix la notícia `impactId` amb la de la pàgina següent del mateix recull:
 * es conserva la primera (amb el rang de pàgines ampliat) i s'esborra la segona.
 */
export async function mergeImpactWithNextPageInSupabase(impactId: string) {
  const { data: current, error: currentError } = await supabase
    .from("press_impacts")
    .select("id, recull_id, pdf_page_start, pdf_page_end, extracted_text, detected_links")
    .eq("id", impactId)
    .single();

  if (currentError) throw currentError;
  if (!current) throw new Error("No s'ha trobat la notícia.");

  const currentEnd = current.pdf_page_end || current.pdf_page_start;
  const nextPage = Number(currentEnd || 0) + 1;

  const { data: next, error: nextError } = await supabase
    .from("press_impacts")
    .select("id, recull_id, pdf_page_start, pdf_page_end, extracted_text, detected_links")
    .eq("recull_id", current.recull_id)
    .eq("pdf_page_start", nextPage)
    .maybeSingle();

  if (nextError) throw nextError;
  if (!next) throw new Error(`No hi ha cap notícia a la pàgina ${nextPage} per unir.`);

  const mergedLinks = Array.from(
    new Set([...((current.detected_links ?? []) as string[]), ...((next.detected_links ?? []) as string[])]),
  );

  const mergedText = [current.extracted_text, next.extracted_text]
    .filter(Boolean)
    .join("\n\n--- PÀGINA UNIDA ---\n\n");

  const { error: updateError } = await supabase
    .from("press_impacts")
    .update({
      pdf_page_end: next.pdf_page_end || next.pdf_page_start,
      extracted_text: mergedText || null,
      detected_links: mergedLinks,
      updated_at: new Date().toISOString(),
    })
    .eq("id", current.id);

  if (updateError) throw updateError;

  const { error: deleteError } = await supabase.from("press_impacts").delete().eq("id", next.id);
  if (deleteError) throw deleteError;
}
