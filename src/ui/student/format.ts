const DAY_FORMAT = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" });
const SHORT_FORMAT = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });

/** "7 de dezembro de 2026". */
export const formatDay = (iso: string) => DAY_FORMAT.format(new Date(iso));

/** "7 de dez." */
export const formatShortDay = (iso: string) => SHORT_FORMAT.format(new Date(iso));

export const formatDuration = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60} min` : ""}` : `${minutes} min`);

export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;
