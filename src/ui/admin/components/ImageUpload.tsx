import { ImagePlus, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { uploadImage } from "@/application/admin-use-cases";
import type { MediaFolder, PreparedImage, UploadedImage } from "@/application/ports";
import { cn } from "@/ui/lib/cn";
import { useMutation } from "../hooks";
import { prepareImage } from "../lib/prepare-image";

type PrepareImage = (file: File) => Promise<PreparedImage>;

function useImageUpload(folder: MediaFolder, prepare: PrepareImage) {
  return useMutation(async (deps, file: File) => uploadImage(deps, await prepare(file), folder));
}

interface FileDropZoneProps {
  /** Tipos que o seletor de arquivo mostra (atributo accept). */
  accept: string;
  onFile: (file: File) => void;
  pending: boolean;
  pendingLabel: string;
  error: Error | null;
  className?: string;
  children: ReactNode;
  label: string;
  /** Permite levar o foco até aqui quando o campo tem erro. */
  name?: string;
}

/** Área de envio de arquivo: clique, teclado (é um botão) ou arrastar e soltar. Quem usa decide o que fazer com o arquivo. */
export function FileDropZone({ accept, onFile, pending, pendingLabel, error, className, children, label, name }: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const pick = (file: File | undefined) => {
    if (file) onFile(file);
  };

  const onDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragging(false);
    pick(event.dataTransfer.files[0]);
  };

  return (
    <div>
      <button
        type="button"
        name={name}
        aria-label={label}
        disabled={pending}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "grid w-full place-items-center rounded-2xl border border-dashed text-center transition-colors disabled:cursor-wait",
          dragging ? "border-electric bg-electric/10" : "border-line-strong hover:border-white/30 hover:bg-white/[0.03]",
          className,
        )}
      >
        {pending ? (
          <span className="flex flex-col items-center gap-2 text-sm text-mist">
            <Loader2 aria-hidden className="size-5 animate-spin text-electric" />
            {pendingLabel}
          </span>
        ) : (
          children
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-[#ff7a7a]">
          {error.message}
        </p>
      )}
    </div>
  );
}

interface DropZoneProps {
  folder: MediaFolder;
  onUploaded: (image: UploadedImage) => void;
  /** Como a imagem é reduzida antes de subir. Padrão: print de até 1080x1920. */
  prepare?: PrepareImage;
  className?: string;
  children: ReactNode;
  label: string;
  /** Permite levar o foco até aqui quando o campo tem erro. */
  name?: string;
}

/** Envio de imagem: reduz, converte para WebP e sobe para a pasta do armazenamento. */
export function DropZone({ folder, onUploaded, prepare = prepareImage, ...zone }: DropZoneProps) {
  const upload = useImageUpload(folder, prepare);
  // Ao terminar o envio, vale o formulário de agora (a pessoa pode ter mexido em outro campo enquanto subia).
  const onUploadedRef = useRef(onUploaded);
  useEffect(() => {
    onUploadedRef.current = onUploaded;
  });

  const handleFile = async (file: File) => {
    const uploaded = await upload.run(file);
    if (uploaded) onUploadedRef.current(uploaded);
  };

  return (
    <FileDropZone
      accept="image/png,image/jpeg,image/webp"
      onFile={(file) => void handleFile(file)}
      pending={upload.pending}
      pendingLabel="Enviando…"
      error={upload.error}
      {...zone}
    />
  );
}

interface SingleImageFieldProps {
  label: string;
  name: string;
  hint?: string;
  error?: string;
  folder: MediaFolder;
  value: string;
  alt: string;
  onUploaded: (image: UploadedImage) => void;
}

export function SingleImageField({ label, name, hint, error, folder, value, alt, onUploaded }: SingleImageFieldProps) {
  return (
    // Lado a lado só quando a coluna comporta (container query): na aba Site a coluna é estreita e
    // um print largo empurrava o botão para baixo da prévia.
    <div className="@container">
      <p className="text-sm font-medium text-fog">{label}</p>
      <div className="mt-2 flex flex-col gap-3 @md:flex-row @md:items-start">
        {value && (
          <img
            src={value}
            alt={alt}
            className="h-56 w-auto max-w-full min-w-0 self-start rounded-2xl border border-line object-contain @md:max-w-[calc(100%-10.75rem)]"
          />
        )}
        <DropZone
          folder={folder}
          name={name}
          onUploaded={onUploaded}
          label={value ? "Trocar imagem" : "Enviar imagem"}
          className={cn(value ? "h-20 @md:h-56 @md:w-40 @md:shrink-0" : "h-40", error && "border-alert/70")}
        >
          <span className="flex flex-col items-center gap-1.5 px-4 text-sm text-mist">
            <ImagePlus aria-hidden className="size-5 text-electric" />
            <span className="font-medium text-white">{value ? "Trocar print" : "Enviar print"}</span>
            {!value && <span className="text-xs">Clique ou arraste. PNG, JPG ou WebP.</span>}
          </span>
        </DropZone>
      </div>
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-[#ff7a7a]">{error}</p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-mist">{hint}</p>
      )}
    </div>
  );
}

interface GalleryFieldProps {
  label: string;
  hint?: string;
  error?: string;
  folder: MediaFolder;
  images: string[];
  max: number;
  onChange: (images: string[]) => void;
  /** Nome de cada posição (ex.: a aba em que o print aparece no site). Sem ele, "Print N". */
  itemLabel?: (index: number) => string;
}

const defaultItemLabel = (index: number) => `Print ${index + 1}`;

export function GalleryField({ label, hint, error, folder, images, max, onChange, itemLabel = defaultItemLabel }: GalleryFieldProps) {
  return (
    <div>
      <p className="text-sm font-medium text-fog">{label}</p>
      <ul className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-4">
        {images.map((src, index) => (
          <li key={src} className="relative">
            <img src={src} alt={itemLabel(index)} className="aspect-[9/16] w-full rounded-xl border border-line object-cover object-top" />
            <p className="mt-1.5 truncate text-center text-xs font-medium text-fog">{itemLabel(index)}</p>
            <button
              type="button"
              onClick={() => onChange(images.filter((item) => item !== src))}
              aria-label={`Remover ${itemLabel(index)}`}
              className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-black/75 text-white backdrop-blur hover:bg-alert"
            >
              <X aria-hidden className="size-4" />
            </button>
          </li>
        ))}
        {images.length < max && (
          <li>
            <DropZone
              folder={folder}
              onUploaded={(image) => onChange([...images, image.url])}
              label="Adicionar print"
              className="aspect-[9/16]"
            >
              <span className="flex flex-col items-center gap-1.5 px-2 text-center text-xs text-mist">
                <ImagePlus aria-hidden className="size-5 text-electric" />
                Adicionar
                <span className="font-medium text-fog">{itemLabel(images.length)}</span>
              </span>
            </DropZone>
          </li>
        )}
      </ul>
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-[#ff7a7a]">{error}</p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-mist">{hint}</p>
      )}
    </div>
  );
}

interface AvatarFieldProps {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (url: string) => void;
}

/** Foto redonda de perfil: enviar, trocar ou tirar. */
export function AvatarField({ label, hint, error, value, onChange }: AvatarFieldProps) {
  return (
    <div>
      <p className="text-sm font-medium text-fog">{label}</p>
      <div className="mt-2 flex items-center gap-4">
        <DropZone
          folder="accounts"
          name="avatarUrl"
          label={value ? "Trocar foto de perfil" : "Enviar foto de perfil"}
          onUploaded={(image) => onChange(image.url)}
          className={cn("size-20 overflow-hidden rounded-full p-0", error && "border-alert/70")}
        >
          {value ? (
            <img src={value} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus aria-hidden className="size-5 text-electric" />
          )}
        </DropZone>
        <div className="min-w-0 text-sm">
          <p className="text-mist">{value ? "Clique na foto para trocar." : "Clique ou arraste a foto."}</p>
          {value && (
            <button type="button" onClick={() => onChange("")} className="mt-1 inline-flex items-center gap-1 text-xs text-[#ff9a9a] hover:text-[#ffb3b3]">
              <X aria-hidden className="size-3.5" /> Tirar foto
            </button>
          )}
        </div>
      </div>
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-[#ff7a7a]">{error}</p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-mist">{hint}</p>
      )}
    </div>
  );
}
