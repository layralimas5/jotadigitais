import { CalendarPlus, Eye, Infinity as InfinityIcon, KeyRound, Lock, LockOpen, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  extendStudentAccess,
  makeStudentAccessLifetime,
  removeStudent,
  resetStudentPassword,
  setStudentStatus,
  studentUpdateSchema,
  updateStudent,
} from "@/application/course-use-cases";
import { fieldErrorsOf } from "@/application/schemas";
import { STUDENT_ACCESS_LABEL, studentAccessOf, type Student } from "@/domain/course";
import { Button, ButtonLink } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { useViewRole } from "../admin-view";
import { InlineError } from "../components/AdminUi";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { TextAreaField } from "../components/FormControls";
import { Modal } from "../components/Modal";
import { useMutation } from "../hooks";
import { formatDate, formatRelative } from "../lib/dates";
import { formatPhone } from "../lib/whatsapp";
import { useToast } from "../toast";
import type { IssuedCredentials } from "./CredentialsCard";
import { Badge } from "./StudentsUi";
import { ACCESS_TONE } from "./StudentCard";
import { studentPreviewPath } from "../navigation";

const EXTEND_OPTIONS = [30, 90, 365] as const;

interface StudentActionsDialogProps {
  student: Student | null;
  percent: number;
  readOnly: boolean;
  onClose: () => void;
  onChanged: () => void;
  onCredentials: (credentials: IssuedCredentials) => void;
}

/** Tudo o que dá para fazer com um aluno, numa janela só (no celular vira folha de baixo). */
export function StudentActionsDialog({ student, percent, readOnly, onClose, onChanged, onCredentials }: StudentActionsDialogProps) {
  return (
    <Modal open={student !== null} title={student?.name ?? "Aluno"} description={student?.email} onClose={onClose}>
      {student && (
        <div className="space-y-6">
          <StudentSummary student={student} percent={percent} />
          <ViewAsStudent student={student} />
          {!readOnly && (
            <>
              <AccessActions key={`access-${student.userId}`} student={student} onChanged={onChanged} onCredentials={onCredentials} onRemoved={onClose} />
              <EditStudentForm key={`edit-${student.userId}`} student={student} onChanged={onChanged} />
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

/** "Ver como aluno": só no painel da desenvolvedora (o do Jota não muda). */
function ViewAsStudent({ student }: { student: Student }) {
  if (useViewRole() !== "developer") return null;
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-ink/40 p-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-mist">A área do aluno exatamente como {student.name.split(/\s+/)[0]} vê. Só leitura.</p>
      <ButtonLink to={studentPreviewPath(student.userId)} variant="secondary" className="shrink-0">
        <Eye aria-hidden className="size-4" /> Ver como aluno
      </ButtonLink>
    </div>
  );
}

function StudentSummary({ student, percent }: { student: Student; percent: number }) {
  const access = studentAccessOf(student);
  return (
    <dl className="grid grid-cols-2 gap-3 text-sm">
      <div>
        <dt className="text-xs text-mist">Situação</dt>
        <dd className="mt-1">
          <Badge tone={ACCESS_TONE[access]}>{STUDENT_ACCESS_LABEL[access]}</Badge>
        </dd>
      </div>
      <div>
        <dt className="text-xs text-mist">Prazo</dt>
        <dd className="mt-1 text-white">{student.accessUntil ? formatDate(student.accessUntil) : "Vitalício"}</dd>
      </div>
      <div>
        <dt className="text-xs text-mist">Liberado em</dt>
        <dd className="mt-1 text-white">{formatDate(student.grantedAt)}</dd>
      </div>
      <div>
        <dt className="text-xs text-mist">Último acesso</dt>
        <dd className="mt-1 text-white">{student.lastSeenAt ? formatRelative(student.lastSeenAt) : "Nunca entrou"}</dd>
      </div>
      <div>
        <dt className="text-xs text-mist">WhatsApp</dt>
        <dd className="mt-1 text-white">{student.whatsapp ? formatPhone(student.whatsapp) : "Sem número"}</dd>
      </div>
      <div>
        <dt className="text-xs text-mist">Progresso</dt>
        <dd className="mt-1 text-white tabular-nums">{percent}% das aulas</dd>
      </div>
    </dl>
  );
}

const succeed =
  <A extends unknown[]>(action: (...args: A) => Promise<unknown>) =>
  async (...args: A): Promise<true> => {
    await action(...args);
    return true;
  };

function AccessActions({
  student,
  onChanged,
  onCredentials,
  onRemoved,
}: {
  student: Student;
  onChanged: () => void;
  onCredentials: (credentials: IssuedCredentials) => void;
  onRemoved: () => void;
}) {
  const toast = useToast();
  const [customDays, setCustomDays] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const extend = useMutation(succeed(extendStudentAccess));
  const lifetime = useMutation(succeed(makeStudentAccessLifetime));
  const status = useMutation(succeed(setStudentStatus));
  const password = useMutation(resetStudentPassword);
  const remove = useMutation(succeed(removeStudent));
  const pending = extend.pending || lifetime.pending || status.pending || password.pending || remove.pending;
  const error = extend.error ?? lifetime.error ?? status.error ?? password.error ?? remove.error;
  const blocked = student.status === "blocked";

  const doExtend = async (days: unknown) => {
    if (!(await extend.run(student, days))) return;
    setCustomDays("");
    toast.show("Prazo prorrogado.");
    onChanged();
  };

  const doLifetime = async () => {
    if (!(await lifetime.run(student.userId))) return;
    toast.show("Acesso agora é vitalício.");
    onChanged();
  };

  const doToggleBlock = async () => {
    if (!(await status.run(student.userId, blocked ? "active" : "blocked"))) return;
    toast.show(blocked ? "Aluno desbloqueado." : "Aluno bloqueado: ele não entra mais nas aulas.");
    onChanged();
  };

  const doNewPassword = async () => {
    const created = await password.run(student.userId);
    if (!created) return;
    onCredentials({ name: student.name, email: student.email, whatsapp: student.whatsapp, password: created });
  };

  const doRemove = async () => {
    if (!(await remove.run(student.userId))) return;
    toast.show("Aluno removido da área do aluno.");
    setConfirmRemove(false);
    onRemoved();
    onChanged();
  };

  const onCustomSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void doExtend(Number(customDays.trim() || Number.NaN));
  };

  return (
    <section aria-labelledby="access-actions" className="space-y-4">
      <h3 id="access-actions" className="text-sm font-semibold text-white">
        Acesso
      </h3>
      <div>
        <p className="text-xs text-mist">Prorrogar (soma ao prazo atual, ou conta de hoje se já venceu)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {EXTEND_OPTIONS.map((days) => (
            <Button key={days} variant="secondary" disabled={pending} onClick={() => void doExtend(days)}>
              <CalendarPlus aria-hidden className="size-4" /> +{days} dias
            </Button>
          ))}
        </div>
        <form noValidate onSubmit={onCustomSubmit} className="mt-3 flex items-end gap-2">
          <TextField
            label="Outro número de dias"
            name="customDays"
            type="number"
            inputMode="numeric"
            min={1}
            max={3650}
            value={customDays}
            onChange={(event) => setCustomDays(event.target.value)}
            className="min-w-0 flex-1"
          />
          <Button type="submit" variant="secondary" disabled={pending || !customDays.trim()} className="h-12">
            Prorrogar
          </Button>
        </form>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {student.accessUntil && (
          <Button variant="secondary" disabled={pending} onClick={() => void doLifetime()}>
            <InfinityIcon aria-hidden className="size-4" /> Tornar vitalício
          </Button>
        )}
        <Button variant="secondary" disabled={pending} onClick={() => void doToggleBlock()}>
          {blocked ? <LockOpen aria-hidden className="size-4" /> : <Lock aria-hidden className="size-4" />}
          {blocked ? "Desbloquear" : "Bloquear"}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => void doNewPassword()}>
          <KeyRound aria-hidden className="size-4" /> Nova senha
        </Button>
        <Button variant="ghost" disabled={pending} onClick={() => setConfirmRemove(true)} className="text-[#ff9a9a] hover:text-[#ffb3b3]">
          <Trash2 aria-hidden className="size-4" /> Remover aluno
        </Button>
      </div>
      {error && <InlineError message={error.message} />}
      <ConfirmDialog
        open={confirmRemove}
        title={`Remover ${student.name}?`}
        description="Ele sai da lista e perde o acesso às aulas, junto com o progresso. Para voltar, é preciso liberar de novo."
        confirmLabel="Remover"
        pending={remove.pending}
        onConfirm={() => void doRemove()}
        onClose={() => setConfirmRemove(false)}
      />
    </section>
  );
}

function EditStudentForm({ student, onChanged }: { student: Student; onChanged: () => void }) {
  const toast = useToast();
  const [values, setValues] = useState({ name: student.name, whatsapp: student.whatsapp ?? "", note: student.note });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation(succeed(updateStudent));

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const raw = { name: values.name, whatsapp: values.whatsapp || null, note: values.note };
    const result = studentUpdateSchema.safeParse(raw);
    setErrors(result.success ? {} : fieldErrorsOf(result.error));
    if (!result.success) return;
    if (!(await save.run(student.userId, raw))) return;
    toast.show("Dados do aluno salvos.");
    onChanged();
  };

  return (
    <form noValidate onSubmit={onSubmit} aria-labelledby="edit-student" aria-busy={save.pending} className="space-y-4 border-t border-line pt-5">
      <h3 id="edit-student" className="text-sm font-semibold text-white">
        Dados
      </h3>
      <TextField label="Nome" name="name" maxLength={80} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} error={errors.name} />
      <TextField
        label="WhatsApp"
        name="whatsapp"
        type="tel"
        inputMode="tel"
        value={values.whatsapp}
        onChange={(event) => setValues({ ...values, whatsapp: event.target.value })}
        error={errors.whatsapp}
      />
      <TextAreaField
        label="Anotação (só você vê)"
        name="note"
        rows={3}
        maxLength={1000}
        value={values.note}
        onChange={(event) => setValues({ ...values, note: event.target.value })}
        error={errors.note}
      />
      {save.error && <InlineError message={save.error.message} />}
      <div className="flex justify-end">
        <Button type="submit" disabled={save.pending}>
          {save.pending ? "Salvando…" : "Salvar dados"}
        </Button>
      </div>
    </form>
  );
}
