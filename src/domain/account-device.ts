/** Aparelho em que a conta está logada. Vai na mensagem de entrega para quem comprou (mesma checagem do banco). */
export const ACCOUNT_DEVICES = ["iphone", "android"] as const;

export type AccountDevice = (typeof ACCOUNT_DEVICES)[number];

export const ACCOUNT_DEVICE_LABEL: Record<AccountDevice, string> = {
  iphone: "iPhone",
  android: "Android",
};

export const isAccountDevice = (value: unknown): value is AccountDevice => ACCOUNT_DEVICES.includes(value as AccountDevice);

/** Valor de `{dispositivo}` na mensagem de entrega. Sem aparelho marcado, a linha sai da mensagem. */
export const deviceLabelOf = (device: AccountDevice | null): string | undefined => (device ? ACCOUNT_DEVICE_LABEL[device] : undefined);
