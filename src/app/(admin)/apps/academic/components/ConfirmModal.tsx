"use client";

import { ReactNode, useEffect, useState } from "react";

interface ConfirmModalProps {
    isOpen: boolean;
    title: string;
    message: ReactNode;
    confirmLabel?: string;
    // the confirm button's color (a deletion's, unless told)
    confirmClass?: string;
    // Optional extra choice, e.g. "also delete its sub-subjects".
    optionLabel?: string;
    loading?: boolean;
    onClose: () => void;
    onConfirm: (optionChecked: boolean) => void;
}

export function ConfirmModal({
    isOpen,
    title,
    message,
    confirmLabel = "Eliminar",
    confirmClass = "btn-error",
    optionLabel,
    loading,
    onClose,
    onConfirm,
}: ConfirmModalProps) {
    const [optionChecked, setOptionChecked] = useState(false);

    useEffect(() => {
        if (isOpen) setOptionChecked(false);
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-md">
                <h3 className="text-lg font-bold">{title}</h3>
                <div className="text-base-content/70 py-4">{message}</div>
                {optionLabel && (
                    <label className="label cursor-pointer justify-start gap-3">
                        <input
                            type="checkbox"
                            className="checkbox checkbox-error checkbox-sm"
                            checked={optionChecked}
                            onChange={(e) => setOptionChecked(e.target.checked)}
                        />
                        <span className="label-text">{optionLabel}</span>
                    </label>
                )}
                <div className="modal-action">
                    <button className="btn btn-ghost" onClick={onClose} disabled={loading}>
                        Cancelar
                    </button>
                    <button
                        className={`btn ${confirmClass}`}
                        onClick={() => onConfirm(optionChecked)}
                        disabled={loading}>
                        {loading ? <span className="loading loading-spinner loading-sm"></span> : confirmLabel}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={() => !loading && onClose()}></div>
        </div>
    );
}
