import { z } from "zod";
import { RESTOCK_NOTE_MAX, type RestockAnnouncement, type RestockAnswer } from "@/domain/weekly-notices";
import type { AdminDeps } from "./admin-use-cases";
import { parseOrThrow } from "./schemas";

/** Respostas do Jota ao card da remessa: uma por semana (a semana começa na segunda). */
export interface RestockAnnouncementRepository {
  /** Resposta da semana que começa em `weekStart` (AAAA-MM-DD), se já houver. */
  findWeek(weekStart: string): Promise<RestockAnnouncement | null>;
  /** Todas, da semana mais recente para a mais antiga. */
  listAll(): Promise<RestockAnnouncement[]>;
  /** Grava a resposta da semana de hoje (responder de novo troca a anterior) e avisa a desenvolvedora. */
  answer(answer: RestockAnswer): Promise<void>;
}

const optionalDate = z.union([z.iso.date("Data inválida."), z.literal("")]).transform((value) => value || null);

const restockAnswerSchema = z.object({
  nextBatchOn: optionalDate,
  cartOpensOn: optionalDate,
  note: z
    .string()
    .trim()
    .max(RESTOCK_NOTE_MAX, `Escreva até ${RESTOCK_NOTE_MAX} caracteres.`)
    .transform((value) => value || null),
});

export function findWeekRestockAnnouncement(deps: AdminDeps, weekStart: string): Promise<RestockAnnouncement | null> {
  return deps.restock.findWeek(weekStart);
}

export function listRestockAnnouncements(deps: AdminDeps): Promise<RestockAnnouncement[]> {
  return deps.restock.listAll();
}

export function answerRestockPrompt(deps: AdminDeps, raw: unknown): Promise<void> {
  return deps.restock.answer(parseOrThrow(restockAnswerSchema, raw));
}
