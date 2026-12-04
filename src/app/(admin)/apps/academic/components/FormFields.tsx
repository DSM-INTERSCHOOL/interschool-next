import { ReactNode } from "react";

import { SelectOption, withCurrentValue } from "../hooks/useAcademicOptions";

interface FieldShellProps {
    label: string;
    hint?: string;
    className?: string;
    children: ReactNode;
}

export const FieldShell = ({ label, hint, className = "", children }: FieldShellProps) => (
    <div className={`form-control ${className}`}>
        <label className="label">
            <span className="label-text">{label}</span>
        </label>
        {children}
        {hint && <span className="text-base-content/60 mt-1 text-xs">{hint}</span>}
    </div>
);

interface SelectFieldProps {
    label: string;
    value: string;
    options: SelectOption[];
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    hint?: string;
    className?: string;
}

export const SelectField = ({
    label,
    value,
    options,
    onChange,
    placeholder = "Sin asignar",
    disabled,
    hint,
    className,
}: SelectFieldProps) => (
    <FieldShell label={label} hint={hint} className={className}>
        <select
            className="select select-bordered w-full"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}>
            <option value="">{placeholder}</option>
            {withCurrentValue(options, value).map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
    </FieldShell>
);

interface TextFieldProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    type?: "text" | "number" | "date" | "datetime-local";
    placeholder?: string;
    disabled?: boolean;
    hint?: string;
    className?: string;
    step?: string;
    inputMode?: "numeric" | "decimal" | "text";
}

export const TextField = ({
    label,
    value,
    onChange,
    type = "text",
    placeholder,
    disabled,
    hint,
    className,
    step,
    inputMode,
}: TextFieldProps) => (
    <FieldShell label={label} hint={hint} className={className}>
        <input
            type={type}
            step={step}
            inputMode={inputMode}
            className="input input-bordered w-full"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            disabled={disabled}
        />
    </FieldShell>
);

interface CheckboxFieldProps {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    hint?: string;
    disabled?: boolean;
}

export const CheckboxField = ({ label, checked, onChange, hint, disabled }: CheckboxFieldProps) => (
    <div className="form-control">
        <label className="label cursor-pointer justify-start gap-3">
            <input
                type="checkbox"
                className="checkbox checkbox-primary checkbox-sm"
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
                disabled={disabled}
            />
            <span className="label-text">{label}</span>
        </label>
        {hint && <span className="text-base-content/60 text-xs">{hint}</span>}
    </div>
);

export const FormSection = ({ title, children }: { title: string; children: ReactNode }) => (
    <>
        <h3 className="text-base-content/70 mt-6 mb-2 text-sm font-semibold uppercase first:mt-0">{title}</h3>
        {children}
    </>
);

export const ErrorAlert = ({ message }: { message: string | null }) =>
    message ? (
        <div className="alert alert-error mb-4">
            <span className="iconify lucide--alert-circle size-6"></span>
            <div>{message}</div>
        </div>
    ) : null;
