"use client";

import { useEffect, useMemo, useRef } from "react";

import { FieldShell } from "../../components/FormFields";

export const LOGO_TYPES = ["image/png", "image/jpeg", "image/gif"];
export const LOGO_MAX_BYTES = 1024 * 1024;

// Why a file can't be a logo (null: it can).
export const logoProblem = (file: File): string | null => {
    if (!LOGO_TYPES.includes(file.type)) return "El logo debe ser una imagen PNG, JPG o GIF";
    if (file.size > LOGO_MAX_BYTES) return "El logo debe pesar a lo más 1 MB";
    return null;
};

interface LogoFieldProps {
    label: string;
    hint?: string;
    /** the saved logo's URL */
    current: string | null;
    /** the file chosen (uploaded on save) */
    file: File | null;
    /** the saved logo is taken away on save */
    removed: boolean;
    onChoose: (file: File | null) => void;
    onRemove: () => void;
    className?: string;
}

// A logo: what it shows (the chosen file, else the saved one), choose another
// and take it away. Nothing changes until the form is saved.
export function LogoField({ label, hint, current, file, removed, onChoose, onRemove, className }: LogoFieldProps) {
    const input = useRef<HTMLInputElement>(null);
    const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
    useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);
    const shown = preview ?? (removed ? null : current);

    return (
        <FieldShell label={label} hint={hint} className={className}>
            <div className="flex flex-wrap items-center gap-4">
                <div className="border-base-300 bg-base-200/40 rounded-box flex h-20 w-48 items-center justify-center border border-dashed p-2">
                    {shown ? (
                        <img src={shown} alt="Logo del plantel" className="max-h-full max-w-full object-contain" />
                    ) : (
                        <span className="text-base-content/50 text-xs">Sin logo</span>
                    )}
                </div>
                <div className="flex flex-col gap-2">
                    <input
                        ref={input}
                        type="file"
                        accept={LOGO_TYPES.join(",")}
                        className="hidden"
                        onChange={(e) => {
                            onChoose(e.target.files?.[0] ?? null);
                            e.target.value = "";
                        }}
                    />
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => input.current?.click()}>
                        <span className="iconify lucide--upload size-4"></span>
                        {shown ? "Cambiar logo" : "Subir logo"}
                    </button>
                    {file && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChoose(null)}>
                            Descartar el elegido
                        </button>
                    )}
                    {!file && current && !removed && (
                        <button type="button" className="btn btn-ghost btn-sm text-error" onClick={onRemove}>
                            <span className="iconify lucide--trash-2 size-4"></span>
                            Quitar logo
                        </button>
                    )}
                    {(file || removed) && (
                        <span className="text-warning text-xs">Se guarda al {current ? "actualizar" : "guardar"}.</span>
                    )}
                </div>
            </div>
        </FieldShell>
    );
}
