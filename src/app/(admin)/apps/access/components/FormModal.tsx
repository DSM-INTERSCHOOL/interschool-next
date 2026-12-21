"use client";

import { ReactNode } from "react";

interface FormModalProps {
    open: boolean;
    title: string;
    error?: string | null;
    saving?: boolean;
    onClose: () => void;
    onSave: () => void;
    children: ReactNode;
    wide?: boolean;
}

export function FormModal({ open, title, error, saving, onClose, onSave, children, wide }: FormModalProps) {
    if (!open) return null;
    return (
        <div className="modal modal-open">
            <div className={`modal-box ${wide ? "max-w-3xl" : "max-w-lg"}`}>
                <h3 className="mb-4 text-lg font-bold">{title}</h3>
                {error && <div className="alert alert-error mb-3">{error}</div>}
                <div className="grid gap-3 md:grid-cols-2">{children}</div>
                <div className="modal-action">
                    <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
                        Cancelar
                    </button>
                    <button className="btn btn-primary" onClick={onSave} disabled={saving}>
                        {saving && <span className="loading loading-spinner loading-sm"></span>}
                        Guardar
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={() => !saving && onClose()}></div>
        </div>
    );
}

export function Field({
    label,
    hint,
    wide,
    children,
}: {
    label: string;
    hint?: string;
    wide?: boolean;
    children: ReactNode;
}) {
    return (
        <label className={`form-control ${wide ? "md:col-span-2" : ""}`}>
            <span className="label-text mb-1">{label}</span>
            {children}
            {hint && <span className="text-base-content/60 mt-1 text-xs">{hint}</span>}
        </label>
    );
}
