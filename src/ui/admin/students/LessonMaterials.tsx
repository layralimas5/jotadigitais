import { ExternalLink, FileText, Link2, Trash2, Upload } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { addFileMaterial, addLinkMaterial, materialUrl, removeMaterial } from "@/application/course-use-cases";
import type { CourseMaterial } from "@/domain/course";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { InlineError } from "../components/AdminUi";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useMutation } from "../hooks";
import { useToast } from "../toast";
import { IconButton } from "./StudentsUi";

interface LessonMaterialsProps {
  lessonId: string;
  materials: readonly CourseMaterial[];
  readOnly: boolean;
  onChanged: () => void;
}

/** PDFs e links complementares de uma aula. O aluno vê embaixo do vídeo. */
export function LessonMaterials({ lessonId, materials, readOnly, onChanged }: LessonMaterialsProps) {
  const toast = useToast();
  const [removing, setRemoving] = useState<CourseMaterial | null>(null);
  const open = useMutation(materialUrl);
  const remove = useMutation(async (deps, material: CourseMaterial) => {
    await removeMaterial(deps, material);
    return true;
  });

  const openMaterial = async (material: CourseMaterial) => {
    // Abre a aba antes de esperar o link: senão o navegador do celular bloqueia como pop-up.
    const tab = window.open("about:blank", "_blank");
    const url = await open.run(material);
    if (url && tab) tab.location.href = url;
    else tab?.close();
  };

  const confirmRemove = async () => {
    if (!removing || !(await remove.run(removing))) return;
    toast.show("Material removido.");
    setRemoving(null);
    onChanged();
  };

  return (
    <section aria-labelledby={`materials-${lessonId}`} className="space-y-3 border-t border-line pt-5">
      <h3 id={`materials-${lessonId}`} className="text-sm font-semibold text-white">
        Materiais da aula
      </h3>
      {materials.length === 0 ? (
        <p className="text-sm text-mist">Nenhum material ainda. PDF ou link aparecem embaixo do vídeo para o aluno.</p>
      ) : (
        <ul className="grid gap-2">
          {materials.map((material) => (
            <li key={material.id} className="flex items-center gap-2 rounded-2xl border border-line-strong bg-ink px-3 py-2">
              {material.kind === "file" ? <FileText aria-hidden className="size-4 shrink-0 text-electric-soft" /> : <Link2 aria-hidden className="size-4 shrink-0 text-electric-soft" />}
              <span className="min-w-0 flex-1 truncate text-sm text-white">{material.title}</span>
              <IconButton icon={ExternalLink} label={`Abrir ${material.title}`} onClick={() => void openMaterial(material)} />
              {!readOnly && <IconButton icon={Trash2} tone="danger" label={`Remover ${material.title}`} onClick={() => setRemoving(material)} />}
            </li>
          ))}
        </ul>
      )}
      {open.error && <InlineError message={open.error.message} />}
      {!readOnly && <AddMaterial lessonId={lessonId} onAdded={onChanged} />}
      <ConfirmDialog
        open={removing !== null}
        title="Remover este material?"
        description="Ele some da aula para todos os alunos."
        confirmLabel="Remover"
        pending={remove.pending}
        onConfirm={() => void confirmRemove()}
        onClose={() => setRemoving(null)}
      />
    </section>
  );
}

function AddMaterial({ lessonId, onAdded }: { lessonId: string; onAdded: () => void }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState({ title: "", url: "" });
  const [fileTitle, setFileTitle] = useState("");
  const addLink = useMutation((deps, raw: unknown) => addLinkMaterial(deps, lessonId, raw));
  const addFile = useMutation((deps, title: string, file: File) => addFileMaterial(deps, lessonId, title, file));

  const onLinkSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!(await addLink.run(link))) return;
    setLink({ title: "", url: "" });
    toast.show("Link adicionado à aula.");
    onAdded();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const added = await addFile.run(fileTitle, file);
    if (fileRef.current) fileRef.current.value = "";
    if (!added) return;
    setFileTitle("");
    toast.show("PDF adicionado à aula.");
    onAdded();
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <form noValidate onSubmit={onLinkSubmit} aria-busy={addLink.pending} className="space-y-3 rounded-2xl border border-line p-3">
        <p className="text-xs font-semibold text-fog">Adicionar link</p>
        <TextField label="Nome do link" name="linkTitle" maxLength={120} value={link.title} onChange={(event) => setLink({ ...link, title: event.target.value })} />
        <TextField
          label="Endereço"
          name="linkUrl"
          type="url"
          inputMode="url"
          placeholder="https://"
          value={link.url}
          onChange={(event) => setLink({ ...link, url: event.target.value })}
        />
        {addLink.error && <InlineError message={addLink.error.message} />}
        <Button type="submit" variant="secondary" disabled={addLink.pending} className="w-full">
          <Link2 aria-hidden className="size-4" /> {addLink.pending ? "Adicionando…" : "Adicionar link"}
        </Button>
      </form>
      <div aria-busy={addFile.pending} className="space-y-3 rounded-2xl border border-line p-3">
        <p className="text-xs font-semibold text-fog">Enviar PDF (até 50 MB)</p>
        <TextField
          label="Nome do PDF (opcional)"
          name="fileTitle"
          maxLength={120}
          value={fileTitle}
          onChange={(event) => setFileTitle(event.target.value)}
          hint="Sem nome, vale o nome do arquivo."
        />
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf"
          aria-label="Escolher o PDF"
          className="sr-only"
          onChange={(event) => void onFile(event.target.files?.[0])}
        />
        {addFile.error && <InlineError message={addFile.error.message} />}
        <Button variant="secondary" disabled={addFile.pending} onClick={() => fileRef.current?.click()} className="w-full">
          <Upload aria-hidden className="size-4" /> {addFile.pending ? "Enviando…" : "Escolher PDF"}
        </Button>
      </div>
    </div>
  );
}
