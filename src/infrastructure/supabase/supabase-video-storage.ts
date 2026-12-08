import type { SupabaseClient } from "@supabase/supabase-js";
import type { UploadedVideo, VideoStorage } from "@/application/ports";
import { SiteVideoError, SiteVideoUploadUnavailableError } from "@/domain/errors";
import { SITE_VIDEO_EXTENSION, SITE_VIDEO_TOO_BIG, SITE_VIDEO_WRONG_TYPE, type SiteVideoType } from "@/domain/site-video";

/** Bucket público só de vídeos do site (migration site_videos): até 20 MB, MP4 ou WebM. */
const SITE_VIDEO_BUCKET = "site-videos";
const ONE_YEAR_SECONDS = "31536000";

interface StorageFailure {
  message: string;
  status?: number;
  statusCode?: string;
}

/** Erro do armazenamento numa frase para o Jota. Bucket que não existe quer dizer migration ainda não aplicada. */
function uploadErrorOf(failure: StorageFailure): Error {
  const code = failure.statusCode ?? String(failure.status ?? "");
  if (code === "404" || /bucket not found/i.test(failure.message)) return new SiteVideoUploadUnavailableError();
  if (code === "413" || /maximum allowed size|too large/i.test(failure.message)) return new SiteVideoError(SITE_VIDEO_TOO_BIG);
  if (code === "415" || /mime type/i.test(failure.message)) return new SiteVideoError(SITE_VIDEO_WRONG_TYPE);
  if (code === "403" || /row-level security/i.test(failure.message)) return new SiteVideoError("Seu acesso não permite enviar o vídeo do site.");
  return new Error("Não foi possível enviar o vídeo. Confira a internet e tente de novo.");
}

export class SupabaseVideoStorage implements VideoStorage {
  constructor(private readonly client: SupabaseClient) {}

  async upload(video: Blob, contentType: SiteVideoType): Promise<UploadedVideo> {
    const path = `hero/${crypto.randomUUID()}.${SITE_VIDEO_EXTENSION[contentType]}`;
    const bucket = this.client.storage.from(SITE_VIDEO_BUCKET);
    const { error } = await bucket.upload(path, video, { contentType, cacheControl: ONE_YEAR_SECONDS });
    if (error) {
      console.error(error);
      throw uploadErrorOf(error);
    }
    return { url: bucket.getPublicUrl(path).data.publicUrl };
  }
}
