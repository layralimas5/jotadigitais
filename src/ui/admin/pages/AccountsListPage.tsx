import { PreviousPrice } from "@/ui/components/account/PreviousPrice";
import { BadgeDollarSign, Ban, ChevronDown, ExternalLink, KeyRound, MessageCircle, Plus, Search, Tags, Undo2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { normalizeSearch } from "@/application/catalog";
import { clearAccountBan, deleteAccounts, findDeliveryLogin, listAllAccounts, saveAccount } from "@/application/admin-use-cases";
import { ACCOUNT_STATUSES, formatCount, isMonetized, type Account, type AccountStatus } from "@/domain/account";
import { canEditAnnouncedAccounts, canUseStoreArea } from "@/domain/admin-user";
import { sortCountries, type Country } from "@/domain/country";
import { formatBRL } from "@/domain/money";
import { STOCK_CATEGORY_LABEL, countStockByCategory, stockCategoryOf, type StockCategory } from "@/domain/stock";
import type { DeliveryTarget } from "@/domain/order";
import { PLATFORMS, PLATFORM_LABEL, type Platform } from "@/domain/platform";
import { ButtonLink } from "@/ui/components/Button";
import { AccountAvatar } from "@/ui/components/account/AccountAvatar";
import { PlatformGlyph } from "@/ui/components/PlatformGlyph";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { ACCOUNT_STATUS_LABEL, audienceLabel } from "@/ui/lib/account-presenter";
import { cn } from "@/ui/lib/cn";
import { ShareAccountDialog, type MessageMode } from "../accounts/ShareAccountDialog";
import { HandOverDialog } from "../accounts/HandOverDialog";
import { announcedAccountIdOf } from "../accounts/announce";
import { StockByCategory } from "../accounts/StockByCategory";
import { StorefrontSwitch } from "../accounts/StorefrontSwitch";
import { DeleteDialog, MobileSelectAll, RowTrashButton, SelectAllCheckbox, SelectCheckbox, SelectionBar } from "../components/BulkSelection";
import { Fab, LoadingBlock, PageHeader } from "../components/AdminUi";
import { DeliveryDialog } from "../delivery/DeliveryDialog";
import { useCanEditAccess } from "../accounts/AccountAccessSection";
import { FilterSelect } from "../components/FilterSelect";
import { Pagination } from "../components/Pagination";
import { useViewAccess } from "../admin-view";
import { useAdminQuery, useMutation } from "../hooks";
import { formatDate } from "../lib/dates";
import { useBulkDelete, type Noun } from "../lib/use-bulk-delete";
import { usePagination } from "../lib/use-pagination";
import { useSelection, type Selection } from "../lib/use-selection";
import { useToast } from "../toast";
import { PRICING_PATH } from "../navigation";

const statusTone: Record<AccountStatus, string> = {
  available: "bg-emerald-400/10 text-emerald-300 border-emerald-400/30",
  reserved: "bg-pink/10 text-pink border-pink/30",
  sold: "bg-white/[0.05] text-mist border-white/15",
};

type StatusChange = (account: Account, status: AccountStatus) => void;

const ACCOUNT_NOUN: Noun = { one: "conta", many: "contas", feminine: true };

/** Banida não é um status da conta: ela segue vendida, em observação. */
type StatusFilter = AccountStatus | "all" | "banned";

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Todos os status" },
  ...ACCOUNT_STATUSES.map((option) => ({ value: option, label: ACCOUNT_STATUS_LABEL[option] })),
  { value: "banned", label: "Banidas" },
];

const matchesStatus = (account: Account, filter: StatusFilter) =>
  filter === "all" || (filter === "banned" ? Boolean(account.ban) : account.status === filter);

type MonetizationFilter = "all" | "monetized" | "not_monetized";

const MONETIZATION_OPTIONS: { value: MonetizationFilter; label: string }[] = [
  { value: "all", label: "Monetização" },
  { value: "monetized", label: "Monetizadas" },
  { value: "not_monetized", label: "Não monetizadas" },
];

const matchesMonetization = (account: Account, filter: MonetizationFilter) =>
  filter === "all" || (filter === "monetized") === isMonetized(account);

function MonetizedBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-px text-[0.65rem] font-semibold text-emerald-300">
      <BadgeDollarSign aria-hidden className="size-3" /> Monetizada
    </span>
  );
}

function BanNotice({ account }: { account: Account }) {
  if (!account.ban) return null;
  return (
    <p className="mt-1 flex items-start gap-1 text-xs text-[#ff7a7a]">
      <Ban aria-hidden className="mt-0.5 size-3 shrink-0" />
      <span className="min-w-0 break-words">
        Banida em {formatDate(account.ban.bannedAt)}
        {account.ban.note && <span className="text-fog"> · {account.ban.note}</span>}
      </span>
    </p>
  );
}

/** Troca rápida de status sem abrir o cadastro. No celular abre o seletor nativo do sistema. */
function StatusSelect({ account, onChange, disabled }: { account: Account; onChange: StatusChange; disabled: boolean }) {
  return (
    <label className={cn("relative z-10 inline-flex items-center rounded-full border text-xs font-semibold", statusTone[account.status])}>
      <span className="sr-only">Status de {account.handle}</span>
      <select
        value={account.status}
        disabled={disabled}
        onChange={(event) => onChange(account, event.target.value as AccountStatus)}
        className="cursor-pointer appearance-none bg-transparent py-1 pr-7 pl-3 focus:outline-none disabled:cursor-wait"
      >
        {ACCOUNT_STATUSES.map((option) => (
          <option key={option} value={option} className="bg-surface text-white">
            {ACCOUNT_STATUS_LABEL[option]}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2 size-3.5" />
    </label>
  );
}

function AccountIdentity({ account }: { account: Account }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <AccountAvatar account={account} className="size-10 text-xs" />
      <div className="min-w-0">
        <Link
          to={`/admin/contas/${account.id}`}
          className="block truncate font-semibold text-white after:absolute after:inset-0 hover:text-electric-soft focus-visible:outline-none"
        >
          {account.displayName}
        </Link>
        <p className="flex items-center gap-1.5 truncate text-xs text-mist">
          <PlatformGlyph platform={account.platform} className="size-3.5" />
          <span className="truncate">{account.handle}</span>
          {isMonetized(account) && <MonetizedBadge />}
        </p>
        {account.announcedBy && <p className="truncate text-xs text-mist">Anunciada por {account.announcedBy}</p>}
        <BanNotice account={account} />
      </div>
    </div>
  );
}

function ShareButton({ account, onShare }: { account: Account; onShare: (account: Account) => void }) {
  return (
    <button
      type="button"
      onClick={() => onShare(account)}
      aria-label={`Enviar ${account.handle} pelo WhatsApp`}
      title="Enviar pelo WhatsApp"
      className="relative z-10 grid size-9 place-items-center rounded-full text-[#25d366] hover:bg-[#25d366]/10"
    >
      <MessageCircle aria-hidden className="size-4" />
    </button>
  );
}

/** Venda por fora ou troca de conta. Conta vendida não tem o que entregar. */
function HandOverButton({ account, onHandOver }: { account: Account; onHandOver: ((account: Account) => void) | null }) {
  if (!onHandOver || account.status === "sold") return null;
  return (
    <button
      type="button"
      onClick={() => onHandOver(account)}
      aria-haspopup="dialog"
      aria-label={`Vender por fora ou trocar: ${account.handle}`}
      title="Vender por fora ou trocar"
      className="relative z-10 grid size-9 place-items-center rounded-full text-mist hover:bg-white/[0.06] hover:text-white"
    >
      <KeyRound aria-hidden className="size-4" />
    </button>
  );
}

function ClearBanButton({ account, onClearBan, disabled }: { account: Account; onClearBan: (account: Account) => void; disabled: boolean }) {
  if (!account.ban) return null;
  return (
    <button
      type="button"
      onClick={() => onClearBan(account)}
      disabled={disabled}
      aria-label={`Tirar ${account.handle} das banidas`}
      title="Tirar das banidas"
      className="relative z-10 grid size-9 place-items-center rounded-full text-mist hover:bg-white/[0.06] hover:text-white disabled:cursor-wait"
    >
      <Undo2 aria-hidden className="size-4" />
    </button>
  );
}

function SiteLink({ account }: { account: Account }) {
  return (
    <a
      href={`/contas/${account.slug}`}
      target="_blank"
      rel="noreferrer"
      aria-label={`Ver ${account.handle} no site`}
      className="relative z-10 grid size-9 place-items-center rounded-full text-mist hover:bg-white/[0.06] hover:text-white"
    >
      <ExternalLink aria-hidden className="size-4" />
    </a>
  );
}

interface ListProps {
  accounts: Account[];
  onStatusChange: StatusChange;
  onShare: (account: Account) => void;
  onDelete: (account: Account) => void;
  /** Nulo para quem não cuida de pedidos e financeiro. */
  onHandOver: ((account: Account) => void) | null;
  onClearBan: (account: Account) => void;
  selection: Selection;
  busy: boolean;
  /** Ajudante não apaga conta anunciada: sem caixinha de seleção nem lixeira. */
  canDelete: boolean;
}

const selectedRow = "bg-electric/[0.06] hover:bg-electric/[0.08]";

function AccountsTable({ accounts, onStatusChange, onShare, onDelete, onHandOver, onClearBan, selection, busy, canDelete }: ListProps) {
  return (
    <div className="hidden overflow-hidden rounded-3xl border border-line lg:block">
      <table className="w-full text-left text-sm">
        <thead className="bg-surface text-xs text-mist">
          <tr>
            <th scope="col" className="w-12 py-1.5 pl-3">
              {canDelete && <SelectAllCheckbox selection={selection} total={accounts.length} />}
            </th>
            <th scope="col" className="py-3 pr-5 pl-1 font-medium">Conta</th>
            <th scope="col" className="px-4 py-3 font-medium">Rede</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Público</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Preço</th>
            <th scope="col" className="px-4 py-3 font-medium">Status</th>
            <th scope="col" className="px-4 py-3"><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {accounts.map((account) => (
            <tr
              key={account.id}
              className={cn("relative transition-colors hover:bg-white/[0.02]", selection.selected.has(account.id) && selectedRow)}
            >
              <td className="py-3 pl-3">
                {canDelete && (
                  <SelectCheckbox
                    checked={selection.selected.has(account.id)}
                    label={`Selecionar ${account.handle}`}
                    onChange={() => selection.toggle(account.id)}
                  />
                )}
              </td>
              <td className="py-3 pr-5 pl-1"><AccountIdentity account={account} /></td>
              <td className="px-4 py-3 text-fog">{PLATFORM_LABEL[account.platform]}</td>
              <td className="px-4 py-3 text-right text-fog tabular-nums">
                {formatCount(account.followers)} <span className="text-xs text-mist">{audienceLabel(account).toLowerCase()}</span>
              </td>
              <td className="px-4 py-3 text-right font-semibold text-white tabular-nums">
                <PreviousPrice account={account} className="block text-xs font-normal" />
                {formatBRL(account.price)}
              </td>
              <td className="px-4 py-3"><StatusSelect account={account} onChange={onStatusChange} disabled={busy} /></td>
              <td className="px-4 py-3">
                <span className="flex justify-end">
                  <ClearBanButton account={account} onClearBan={onClearBan} disabled={busy} />
                  <HandOverButton account={account} onHandOver={onHandOver} />
                  <ShareButton account={account} onShare={onShare} />
                  <SiteLink account={account} />
                  {canDelete && <RowTrashButton label={`Apagar ${account.handle}`} onClick={() => onDelete(account)} />}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AccountsCards({ accounts, onStatusChange, onShare, onHandOver, onClearBan, selection, busy, canDelete }: ListProps) {
  return (
    <ul className="grid grid-cols-1 gap-2.5 lg:hidden">
      {accounts.map((account) => (
        <li
          key={account.id}
          className={cn(
            "relative rounded-2xl border border-line bg-surface/60 p-4 transition-transform active:scale-[0.985] active:bg-surface",
            selection.selected.has(account.id) && "border-electric/50 bg-electric/[0.06]",
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-1">
              {canDelete && (
                <SelectCheckbox
                  checked={selection.selected.has(account.id)}
                  label={`Selecionar ${account.handle}`}
                  onChange={() => selection.toggle(account.id)}
                  className="-ml-2"
                />
              )}
              <AccountIdentity account={account} />
            </div>
            <span className="flex shrink-0">
              <ClearBanButton account={account} onClearBan={onClearBan} disabled={busy} />
              <HandOverButton account={account} onHandOver={onHandOver} />
              <ShareButton account={account} onShare={onShare} />
              <SiteLink account={account} />
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-3 text-sm">
            <span className="text-fog tabular-nums">
              {formatCount(account.followers)} <span className="text-xs text-mist">{audienceLabel(account).toLowerCase()}</span>
            </span>
            <span className="flex items-center gap-2">
              <span className="text-right font-semibold text-white tabular-nums">
                <PreviousPrice account={account} withPercent={false} className="block text-xs font-normal" />
                {formatBRL(account.price)}
              </span>
              <StatusSelect account={account} onChange={onStatusChange} disabled={busy} />
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function AccountsListPage() {
  const accounts = useAdminQuery(listAllAccounts, "admin-accounts");
  const toast = useToast();
  // Quem não vê os logins (ajudante sem a aba E-mails) não tem como conferir a senha: o admin confere na ficha.
  const canCheckPassword = useCanEditAccess();
  const changeStatus = useMutation(async (deps, account: Account, status: AccountStatus): Promise<Account | "missing_password"> => {
    if (status === "available" && canCheckPassword) {
      const login = await findDeliveryLogin(deps, account.id);
      if (!login.profile?.password?.trim()) return "missing_password";
    }
    return saveAccount(deps, account.id, { ...account, status });
  });

  const onStatusChange: StatusChange = async (account, status) => {
    const saved = await changeStatus.run(account, status);
    if (saved === "missing_password") {
      toast.show(`${account.handle} está sem a senha do perfil. Preencha na ficha da conta para deixar Disponível.`, "error");
      return;
    }
    if (!saved) {
      toast.show("Não foi possível mudar o status.", "error");
      return;
    }
    toast.show(`${saved.handle}: ${ACCOUNT_STATUS_LABEL[status].toLowerCase()}`);
    accounts.reload();
  };
  const clearBan = useMutation(async (deps, id: string) => {
    await clearAccountBan(deps, id);
    return true;
  });
  const onClearBan = async (account: Account) => {
    if (!(await clearBan.run(account.id))) {
      toast.show("Não foi possível tirar a conta das banidas.", "error");
      return;
    }
    toast.show(`${account.handle} saiu das banidas e continua como vendida`);
    accounts.reload();
  };
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [monetization, setMonetization] = useState<MonetizationFilter>("all");
  const [country, setCountry] = useState<string>("all");
  const [announcer, setAnnouncer] = useState<string>("all");
  const access = useViewAccess();
  const canDelete = canEditAnnouncedAccounts(access);
  const canHandOver = access !== null && canUseStoreArea(access, "orders") && canUseStoreArea(access, "finance");
  const [handingOver, setHandingOver] = useState<Account | null>(null);
  const [delivering, setDelivering] = useState<DeliveryTarget | null>(null);
  const [category, setCategory] = useState<StockCategory | null>(null);
  const [sharing, setSharing] = useState<Account | null>(null);
  const [shareMode, setShareMode] = useState<MessageMode | undefined>(undefined);
  const location = useLocation();
  const navigate = useNavigate();
  const announcedId = announcedAccountIdOf(location.state);

  // Voltando do cadastro de uma conta nova: abre o anúncio para a comunidade uma vez e limpa o pedido.
  useEffect(() => {
    if (!announcedId || accounts.status !== "success") return;
    const created = accounts.data.find((item) => item.id === announcedId);
    navigate(location.pathname + location.search, { replace: true, state: null });
    if (!created) return;
    setShareMode("community");
    setSharing(created);
  }, [announcedId, accounts, navigate, location.pathname, location.search]);

  /** Só os países que têm conta cadastrada, Brasil primeiro. */
  const countryOptions = useMemo<Country[]>(() => {
    if (accounts.status !== "success") return [];
    const byCode = new Map(accounts.data.map((account) => [account.country, account.countryName]));
    return sortCountries([...byCode].map(([code, name]) => ({ code, name })));
  }, [accounts]);


  /** Quem já anunciou alguma conta, em ordem alfabética. */
  const announcers = useMemo<string[]>(() => {
    if (accounts.status !== "success") return [];
    const names = new Set(accounts.data.flatMap((account) => (account.announcedBy ? [account.announcedBy] : [])));
    return [...names].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [accounts]);

  const stockCounts = useMemo(() => (accounts.status === "success" ? countStockByCategory(accounts.data) : []), [accounts]);

  const visible = useMemo(() => {
    if (accounts.status !== "success") return [];
    const needle = normalizeSearch(query);
    return accounts.data.filter(
      (account) =>
        (platform === "all" || account.platform === platform) &&
        matchesStatus(account, status) &&
        (country === "all" || account.country === country) &&
        (announcer === "all" || account.announcedBy === announcer) &&
        matchesMonetization(account, monetization) &&
        (category === null || stockCategoryOf(account) === category) &&
        (!needle || normalizeSearch(`${account.displayName} ${account.handle}`).includes(needle)),
    );
  }, [accounts, query, platform, status, country, announcer, monetization, category]);

  const pagination = usePagination(visible, {
    list: "accounts",
    resetKey: [query, platform, status, country, announcer, monetization, category].join("|"),
  });
  const pageIds = useMemo(() => pagination.pageItems.map((account) => account.id), [pagination.pageItems]);
  const selection = useSelection(pageIds);
  const trash = useBulkDelete<Account>({
    noun: ACCOUNT_NOUN,
    remove: (deps, items) => deleteAccounts(deps, items.map((account) => account.id)),
    onDone: () => {
      selection.clear();
      accounts.reload();
    },
  });
  const askDeleteSelected = () => trash.ask(pagination.pageItems.filter((account) => selection.selected.has(account.id)));

  const listProps: ListProps = {
    accounts: pagination.pageItems,
    onStatusChange,
    onShare: setSharing,
    onDelete: (account) => trash.ask([account]),
    onHandOver: canHandOver ? setHandingOver : null,
    onClearBan: (account) => void onClearBan(account),
    selection,
    busy: changeStatus.pending || clearBan.pending,
    canDelete,
  };

  const total = accounts.status === "success" ? accounts.data.length : 0;
  const available = accounts.status === "success" ? accounts.data.filter((item) => item.status === "available").length : 0;
  const monetized = accounts.status === "success" ? accounts.data.filter(isMonetized).length : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas"
        description={
          accounts.status === "success"
            ? `Contas de TikTok, Instagram e YouTube: ${total} cadastradas, ${available} disponíveis, ${monetized} monetizadas.`
            : "Contas de TikTok, Instagram e YouTube."
        }
        action={
          <div className="flex flex-wrap gap-2">
            <ButtonLink to={PRICING_PATH} variant="secondary">
              <Tags aria-hidden className="size-4" /> Tabela de preços
            </ButtonLink>
            <ButtonLink to="/admin/contas/nova" className="max-md:hidden lg:hidden">
              <Plus aria-hidden className="size-4" /> Nova conta
            </ButtonLink>
          </div>
        }
      />

      <StorefrontSwitch />

      <StockByCategory counts={stockCounts} selected={category} onSelect={setCategory} />

      <div className="flex flex-col gap-3 2xl:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Buscar conta</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-mist" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por nome ou @"
            className="h-11 w-full rounded-full border border-line-strong bg-surface pr-4 pl-11 text-sm text-white placeholder:text-mist focus:border-electric focus:outline-none"
          />
        </label>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:flex 2xl:shrink-0">
          <FilterSelect
            label="Rede"
            className="lg:min-w-0 lg:flex-1 2xl:w-44 2xl:flex-none"
            value={platform}
            options={[{ value: "all", label: "Todas as redes" }, ...PLATFORMS.map((option) => ({ value: option, label: PLATFORM_LABEL[option] }))]}
            onChange={setPlatform}
          />
          <FilterSelect
            label="Status"
            className="lg:min-w-0 lg:flex-1 2xl:w-44 2xl:flex-none"
            value={status}
            options={STATUS_OPTIONS}
            onChange={setStatus}
          />
          <FilterSelect
            label="País"
            className="lg:min-w-0 lg:flex-1 2xl:w-44 2xl:flex-none"
            value={country}
            options={[{ value: "all", label: "Todos os países" }, ...countryOptions.map((option) => ({ value: option.code, label: option.name }))]}
            onChange={setCountry}
          />
          <FilterSelect
            label="Monetização"
            className="lg:min-w-0 lg:flex-1 2xl:w-44 2xl:flex-none"
            value={monetization}
            options={MONETIZATION_OPTIONS}
            onChange={setMonetization}
          />
          {announcers.length > 0 && (
            <FilterSelect
              label="Quem anunciou"
              className="lg:min-w-0 lg:flex-1 2xl:w-44 2xl:flex-none"
              value={announcer}
              options={[{ value: "all", label: "Quem anunciou: todos" }, ...announcers.map((name) => ({ value: name, label: name }))]}
              onChange={setAnnouncer}
            />
          )}
          <ButtonLink to="/admin/contas/nova" className="h-11 w-40 shrink-0 shadow-none hover:shadow-none max-lg:hidden">
            <Plus aria-hidden className="size-4" /> Nova conta
          </ButtonLink>
        </div>
      </div>

      {accounts.status === "loading" && <LoadingBlock />}
      {accounts.status === "error" && <ErrorState message={accounts.error.message} onRetry={accounts.reload} />}
      {accounts.status === "success" && total === 0 && (
        <EmptyState
          title="Nenhuma conta cadastrada"
          description="Cadastre a primeira conta e ela aparece na vitrine do site na hora."
          action={<ButtonLink to="/admin/contas/nova">Cadastrar conta</ButtonLink>}
        />
      )}
      {accounts.status === "success" && total > 0 && visible.length === 0 && (
        <EmptyState
          title="Nenhuma conta com esses filtros"
          description={
            category
              ? `Nenhuma conta de ${STOCK_CATEGORY_LABEL[category]} com esses filtros. Toque no tipo de novo para ver todas.`
              : "Mude a busca, a rede, o status, o país, a monetização ou quem anunciou."
          }
        />
      )}
      {visible.length > 0 && (
        <div ref={pagination.anchorRef} className="scroll-mt-24 space-y-6">
          {canDelete && <MobileSelectAll selection={selection} total={pagination.pageItems.length} />}
          <AccountsTable {...listProps} />
          <AccountsCards {...listProps} />
          <Pagination pagination={pagination} noun={ACCOUNT_NOUN} />
        </div>
      )}
      <HandOverDialog
        account={handingOver}
        accounts={accounts.status === "success" ? accounts.data : []}
        onClose={() => setHandingOver(null)}
        onDone={(target) => {
          setHandingOver(null);
          setDelivering(target);
          accounts.reload();
        }}
      />
      <DeliveryDialog order={delivering} onClose={() => setDelivering(null)} />
      <ShareAccountDialog
        account={sharing}
        initialMode={shareMode}
        onClose={() => {
          setSharing(null);
          setShareMode(undefined);
        }}
      />
      {canDelete && <SelectionBar selection={selection} noun={ACCOUNT_NOUN} onDelete={askDeleteSelected} />}
      <DeleteDialog
        open={trash.open}
        count={trash.pending.length}
        noun={ACCOUNT_NOUN}
        singleName={trash.pending.length === 1 ? (trash.pending[0]?.handle ?? null) : null}
        busy={trash.busy}
        onConfirm={() => void trash.confirm()}
        onClose={trash.cancel}
        consequence="Some da vitrine e do painel na hora. Pedidos e despesas ligados continuam no Financeiro, sem a conta. Não dá para desfazer."
      />
      {selection.selectedIds.length === 0 && <Fab to="/admin/contas/nova" label="Nova conta" />}
    </div>
  );
}
