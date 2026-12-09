import { CircleCheck, Send } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { FEEDBACK_KINDS, FEEDBACK_KIND_LABEL, FEEDBACK_MESSAGE_MAX, type FeedbackKind } from "@/domain/site-feedback";
import { Button } from "@/ui/components/Button";
import { FEEDBACK_KIND_ICON } from "@/ui/components/feedback/feedback-kind";
import { ChoiceCard, TextField } from "@/ui/components/form/Fields";
import { useSiteFeedback } from "@/ui/hooks/useSiteFeedback";
import { cn } from "@/ui/lib/cn";

const KIND_VIEW: Record<FeedbackKind, { description: string; placeholder: string }> = {
  idea: { description: "Algo que deixaria o site ou a compra melhor", placeholder: "Ex.: Seria bom poder filtrar as contas por nicho." },
  problem: { description: "Algo travou, sumiu ou não funcionou", placeholder: "Ex.: No iPhone, o botão de copiar o Pix não funcionou." },
  praise: { description: "Gostou de algo? Conta pra gente", placeholder: "Ex.: Comprei e recebi o acesso em poucos minutos." },
  complaint: { description: "Algo não saiu como você esperava", placeholder: "Ex.: Demorei para ter resposta no WhatsApp." },
};

function KindPicker({ value, onChange, error }: { value: FeedbackKind; onChange: (kind: FeedbackKind) => void; error?: string }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-fog">Sobre o que você quer falar?</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {FEEDBACK_KINDS.map((kind) => {
          const Icon = FEEDBACK_KIND_ICON[kind];
          return (
            <ChoiceCard
              key={kind}
              name="kind"
              value={kind}
              checked={value === kind}
              onChange={() => onChange(kind)}
              title={FEEDBACK_KIND_LABEL[kind]}
              description={KIND_VIEW[kind].description}
              icon={<Icon aria-hidden className="size-5" />}
            />
          );
        })}
      </div>
      {error && <p className="mt-1.5 text-xs font-medium text-[#ff7a7a]">{error}</p>}
    </fieldset>
  );
}

interface MessageFieldProps {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  error?: string;
}

function MessageField({ value, placeholder, onChange, error }: MessageFieldProps) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-fog">
          Sua mensagem
        </label>
        <span aria-hidden className="text-xs text-mist tabular-nums">
          {value.length}/{FEEDBACK_MESSAGE_MAX}
        </span>
      </div>
      <textarea
        id={id}
        name="message"
        rows={5}
        maxLength={FEEDBACK_MESSAGE_MAX}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          "mt-2 w-full rounded-xl border bg-ink px-4 py-3 text-white placeholder:text-mist/70 transition-colors focus:outline-none",
          error ? "border-alert/70 focus:border-alert" : "border-line-strong focus:border-electric",
        )}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-[#ff7a7a]">
          {error}
        </p>
      )}
    </div>
  );
}

function Sent({ onAnother }: { onAnother: () => void }) {
  return (
    <div role="status" className="space-y-5">
      <p className="flex items-start gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-400/[0.08] p-4 text-sm leading-relaxed text-fog">
        <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-emerald-300" />
        <span>
          <strong className="text-white">Mensagem enviada, obrigado!</strong> O Jota lê todas. Se você deixou o WhatsApp e a mensagem pedir resposta, ele te
          chama por lá.
        </span>
      </p>
      <Button variant="secondary" onClick={onAnother}>
        Mandar outra mensagem
      </Button>
    </div>
  );
}

/** Formulário da ouvidoria: assunto e mensagem obrigatórios; nome e WhatsApp só para quem quer resposta. */
export function FeedbackForm() {
  const { state, submit, reset } = useSiteFeedback();
  const [kind, setKind] = useState<FeedbackKind>("idea");
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const errors = state.status === "error" ? state.fieldErrors : {};
  const isPraise = kind === "praise";

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit({ kind, message, name, whatsapp });
  };

  const startOver = () => {
    setMessage("");
    reset();
  };

  if (state.status === "done") return <Sent onAnother={startOver} />;

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={state.status === "submitting"} className="space-y-6">
      <KindPicker value={kind} onChange={setKind} error={errors.kind} />
      <MessageField value={message} placeholder={KIND_VIEW[kind].placeholder} onChange={setMessage} error={errors.message} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={isPraise ? "Seu primeiro nome (opcional)" : "Seu nome (opcional)"}
          autoComplete={isPraise ? "given-name" : "name"}
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
        />
        <TextField
          label="WhatsApp com DDD (opcional)"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(84) 91234-5678"
          hint="Deixe se quiser resposta."
          value={whatsapp}
          onChange={(event) => setWhatsapp(event.target.value)}
          error={errors.whatsapp}
        />
      </div>
      <p className="text-xs leading-relaxed text-mist">
        {isPraise
          ? "Seu elogio pode aparecer no site, só com o seu primeiro nome. Sobrenome e WhatsApp nunca aparecem."
          : "Nome e WhatsApp servem só para responder a sua mensagem. Sem eles, ela chega anônima."}
      </p>
      {state.status === "error" && Object.keys(errors).length === 0 && (
        <p role="alert" className="rounded-2xl border border-alert/30 bg-alert/[0.07] px-4 py-3 text-sm text-white">
          {state.message}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={state.status === "submitting"}>
        <Send aria-hidden className="size-4" />
        {state.status === "submitting" ? "Enviando..." : "Enviar mensagem"}
      </Button>
    </form>
  );
}
