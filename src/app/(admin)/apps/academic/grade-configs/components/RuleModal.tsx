"use client";

import { ReactNode } from "react";

import { ErrorAlert } from "../../components/FormFields";

interface RuleModalProps {
    title: string;
    description: string;
    error: string | null;
    canRemove: boolean; // the type has a rule to remove
    removeLabel: string;
    onRemove: () => void;
    onClose: () => void;
    onApply: () => void;
    children: ReactNode;
}

// The rule of a type of course or of calculated term, opened from the
// config's summary: its changes are applied to the form (saved with it).
export function RuleModal({
    title,
    description,
    error,
    canRemove,
    removeLabel,
    onRemove,
    onClose,
    onApply,
    children,
}: RuleModalProps) {
    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-4xl">
                <h3 className="text-lg font-bold">{title}</h3>
                <p className="text-base-content/70 mt-1 mb-4 text-sm">{description}</p>
                <ErrorAlert message={error} />
                {children}
                <div className="modal-action justify-between">
                    <div>
                        {canRemove && (
                            <button type="button" className="btn btn-ghost text-error" onClick={onRemove}>
                                <span className="iconify lucide--trash-2 size-4"></span>
                                {removeLabel}
                            </button>
                        )}
                    </div>
                    <div className="flex gap-2">
                        <button type="button" className="btn btn-ghost" onClick={onClose}>
                            Cancelar
                        </button>
                        <button type="button" className="btn btn-primary" onClick={onApply}>
                            Aplicar
                        </button>
                    </div>
                </div>
            </div>
            <div className="modal-backdrop" onClick={onClose}></div>
        </div>
    );
}
