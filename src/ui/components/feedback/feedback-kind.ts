import { Bug, Heart, Lightbulb, MessageSquareWarning, type LucideIcon } from "lucide-react";
import type { FeedbackKind } from "@/domain/site-feedback";

/** Ícone de cada assunto da ouvidoria: o mesmo no site e no painel. */
export const FEEDBACK_KIND_ICON: Record<FeedbackKind, LucideIcon> = {
  idea: Lightbulb,
  problem: Bug,
  praise: Heart,
  complaint: MessageSquareWarning,
};
