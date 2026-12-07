/** Aparelho (celular ou computador) em que a conta está logada. Vai na mensagem de entrega para quem comprou (mesma checagem do banco). */
export const ACCOUNT_DEVICES = ["iphone", "android", "pc"] as const;

export type AccountDevice = (typeof ACCOUNT_DEVICES)[number];

export const ACCOUNT_DEVICE_LABEL: Record<AccountDevice, string> = {
  iphone: "iPhone",
  android: "Android",
  pc: "PC",
};

export const isAccountDevice = (value: unknown): value is AccountDevice => ACCOUNT_DEVICES.includes(value as AccountDevice);

/** Valor de `{dispositivo}` na mensagem de entrega. Sem aparelho marcado, a linha sai da mensagem. */
export const deviceLabelOf = (device: AccountDevice | null): string | undefined => (device ? ACCOUNT_DEVICE_LABEL[device] : undefined);

/** Aparelho que vai na entrega: o marcado na ficha da conta ou, sem marcação, o padrão das contas. */
export const resolveAccountDevice = (device: AccountDevice | null, fallback: AccountDevice | null): AccountDevice | null => device ?? fallback;
