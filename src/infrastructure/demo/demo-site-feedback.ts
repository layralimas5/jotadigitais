import type { AdminSiteFeedbackRepository, SiteFeedbackService } from "@/application/ports";
import {
  FEEDBACK_KIND_LABEL,
  canPublishFeedback,
  publicFirstNameOf,
  type DeveloperShelf,
  type FeedbackStatus,
  type PublicPraise,
  type SiteFeedback,
  type SiteFeedbackData,
} from "@/domain/site-feedback";
import { newId, type DemoDatabase } from "./demo-database";
import { MAX_NOTIFICATIONS, notificationsOf } from "./demo-repositories";

/** Mesma regra de `submit_site_feedback`: grava a mensagem e avisa o Jota no sininho. */
export class DemoSiteFeedbackService implements SiteFeedbackService {
  constructor(private readonly db: DemoDatabase) {}

  async submit(data: SiteFeedbackData): Promise<void> {
    const createdAt = new Date().toISOString();
    this.db.write((state) => {
      (state.siteFeedback ??= []).push({ ...data, id: newId("fbk"), status: "new", ticketId: null, forwardedAt: null, publishedAt: null, developerShelf: "inbox", createdAt });
      state.notifications = [
        {
          id: newId("ntf"),
          kind: "feedback" as const,
          title: `Ouvidoria: ${FEEDBACK_KIND_LABEL[data.kind].toLowerCase()}`,
          body: data.message.slice(0, 200),
          link: "/admin/ouvidoria",
          createdAt,
        },
        ...notificationsOf(state),
      ].slice(0, MAX_NOTIFICATIONS);
    });
  }

  /** Mesma regra de `list_public_praise`: só elogio publicado, só o primeiro nome. */
  async listPraise(): Promise<PublicPraise[]> {
    return (this.db.read().siteFeedback ?? [])
      .filter((item) => canPublishFeedback(item) && item.publishedAt)
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
      .map((item) => ({ id: item.id, firstName: publicFirstNameOf(item.name), message: item.message }));
  }
}

export class DemoSiteFeedbackRepository implements AdminSiteFeedbackRepository {
  constructor(private readonly db: DemoDatabase) {}

  async listAll(): Promise<SiteFeedback[]> {
    // Mensagens gravadas antes dos campos novos vêm sem eles.
    return (this.db.read().siteFeedback ?? [])
      .map((item) => ({ ...item, forwardedAt: item.forwardedAt ?? null, publishedAt: item.publishedAt ?? null, developerShelf: item.developerShelf ?? "inbox" }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async setStatus(id: string, status: FeedbackStatus): Promise<void> {
    this.update(id, (item) => ({ ...item, status }));
  }

  /** Mesma regra de `forward_site_feedback`: a mensagem nova passa a lida e a data do primeiro encaminhamento fica. */
  async setForwarded(id: string, forwarded: boolean): Promise<void> {
    this.update(id, (item) =>
      forwarded
        ? { ...item, forwardedAt: item.forwardedAt ?? new Date().toISOString(), status: item.status === "new" ? "read" : item.status }
        : { ...item, forwardedAt: null },
    );
  }

  async setPublished(id: string, published: boolean): Promise<void> {
    this.update(id, (item) => ({ ...item, publishedAt: published && canPublishFeedback(item) ? new Date().toISOString() : null }));
  }

  async linkTicket(id: string, ticketId: string): Promise<void> {
    this.update(id, (item) => ({ ...item, ticketId }));
  }

  async setDeveloperShelf(id: string, shelf: DeveloperShelf): Promise<void> {
    this.update(id, (item) => ({ ...item, developerShelf: shelf }));
  }

  async remove(id: string): Promise<void> {
    this.db.write((state) => {
      state.siteFeedback = (state.siteFeedback ?? []).filter((item) => item.id !== id);
    });
  }

  private update(id: string, change: (item: SiteFeedback) => SiteFeedback): void {
    this.db.write((state) => {
      state.siteFeedback = (state.siteFeedback ?? []).map((item) => (item.id === id ? change(item) : item));
    });
  }
}
