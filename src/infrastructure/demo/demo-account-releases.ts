import type { AccountReleaseChecker, AdminAccountReleaseRepository } from "@/application/ports";
import type { DemoDatabase } from "./demo-database";

/** Mesmo formato do banco: 32 caracteres hexadecimais. */
const newCode = () => crypto.randomUUID().replaceAll("-", "");

/** Links exclusivos guardados no navegador, para o modo demonstração funcionar igual ao site no ar. */
export class DemoAccountReleaseRepository implements AccountReleaseChecker, AdminAccountReleaseRepository {
  constructor(private readonly db: DemoDatabase) {}

  async isValid(slug: string, code: string): Promise<boolean> {
    const { accounts, releaseLinks } = this.db.read();
    const account = accounts.find((item) => item.slug === slug && item.status !== "sold");
    return account !== undefined && releaseLinks?.[account.id] === code;
  }

  async find(accountId: string): Promise<string | null> {
    return this.db.read().releaseLinks?.[accountId] ?? null;
  }

  async renew(accountId: string): Promise<string> {
    const code = newCode();
    this.db.write((state) => {
      state.releaseLinks = { ...state.releaseLinks, [accountId]: code };
    });
    return code;
  }

  async revoke(accountId: string): Promise<void> {
    this.db.write((state) => {
      const { [accountId]: _removed, ...rest } = state.releaseLinks ?? {};
      state.releaseLinks = rest;
    });
  }
}
