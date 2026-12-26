"use client";

import { useState } from "react";

interface ReasonModalProps {
    title: string;
    description: string;
    confirmLabel: string;
    tone?: "primary" | "warning" | "error";
    onConfirm: (reason: string) => Promise<void>;
    onClose: () => void;
}

// Asks the reason of a change (it goes to the history's log) and confirms it.
export function ReasonModal({
    title,
    description,
    confirmLabel,
    tone = "primary",
    onConfirm,
    onClose,
}: ReasonModalProps) {
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);

    const confirm = async () => {
        setSaving(true);
        try {
            await onConfirm(reason.trim());
        } finally {
            setSaving(false);
        }
    };

    return (
        <dialog className="modal modal-open">
            <div className="modal-box">
                <h3 className="text-lg font-medium">{title}</h3>
                <p className="text-base-content/70 mt-2 text-sm">{description}</p>
                <textarea
                    className="textarea textarea-bordered mt-3 w-full"
                    placeholder="Motivo"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                />
                <div className="modal-action">
                    <button type="button" className="btn btn-ghost" onClick={onClose}>
                        Cancelar
                    </button>
                    <button
                        type="button"
                        className={`btn btn-${tone}`}
                        disabled={reason.trim().length < 3 || saving}
                        onClick={confirm}>
                        {saving && <span className="loading loading-spinner loading-sm"></span>}
                        {confirmLabel}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={onClose}></div>
        </dialog>
    );
}
