"use client";

import { useEffect, useMemo, useState } from "react";

import { AcademicReportFilters } from "@/interfaces/IAcademicReport";
import { StageTeacher } from "@/interfaces/ITerm";
import { getOrgConfig } from "@/lib/orgConfig";
import { getStageTeachers } from "@/services/term.service";

import { CampusField } from "../../../components/CampusField";
import { SelectField } from "../../../components/FormFields";
import { useAcademicOptions } from "../../../hooks/useAcademicOptions";
import { useCampusSelection } from "../../../hooks/useCampuses";
import { useAcademicYearOptions, useCoreGroups, useGroupNarrowing } from "../../../hooks/useCoreGroups";
import { TEACHER_ROLE_OPTIONS } from "../../../lib/teachers";

// The filters every academic report and query shares: year, campus, stage,
// program, modality, grade, group and teacher (with their role). Values are
// the keys the record stores ("2026", "LIC", "MKT", "MKT101").
export interface ReportFilterState {
    yearKey: string;
    // the campus (plantel) id: "" while none is chosen (with several),
    // undefined when the campuses couldn't be read (not narrowed)
    campusId?: string;
    stageKey: string;
    programId: string; // core ids (narrowing), turned into keys
    modalityId: string;
    programYearKey: string;
    groupKey: string;
    teacherId: string;
    teacherRole: string;
}

export const EMPTY_REPORT_FILTERS: ReportFilterState = {
    yearKey: "",
    stageKey: "",
    programId: "",
    modalityId: "",
    programYearKey: "",
    groupKey: "",
    teacherId: "",
    teacherRole: "",
};

// Changing a filter clears the ones below it.
const DEPENDENTS: Record<keyof ReportFilterState, (keyof ReportFilterState)[]> = {
    yearKey: ["teacherId"],
    campusId: ["stageKey", "programId", "modalityId", "programYearKey", "groupKey", "teacherId"],
    stageKey: ["programId", "modalityId", "programYearKey", "groupKey", "teacherId"],
    programId: ["modalityId", "programYearKey", "groupKey"],
    modalityId: ["programYearKey", "groupKey"],
    programYearKey: ["groupKey"],
    groupKey: [],
    teacherId: [],
    teacherRole: [],
};

export const useReportFilterKeys = () => {
    const core = useCoreGroups();
    // the dataset's filters, from the state
    const toFilters = (state: ReportFilterState): AcademicReportFilters => ({
        academic_year_id: state.yearKey,
        campus_id: state.campusId || undefined,
        academic_stage_id: state.stageKey || undefined,
        academic_program_id: state.programId ? core.programKeys.get(Number(state.programId)) : undefined,
        academic_modality_id: state.modalityId ? core.modalityKeys.get(Number(state.modalityId)) : undefined,
        program_year_id: state.programYearKey || undefined,
        group_id: state.groupKey || undefined,
        teacher_id: state.teacherId || undefined,
        teacher_roles: state.teacherId && state.teacherRole ? [state.teacherRole] : undefined,
    });
    return { core, toFilters };
};

interface Props {
    value: ReportFilterState;
    onChange: (value: ReportFilterState) => void;
    core: ReturnType<typeof useCoreGroups>;
}

export function ReportFilterBar({ value, onChange, core }: Props) {
    const { years } = useAcademicYearOptions();
    const campus = useCampusSelection();
    const { stages } = useAcademicOptions(campus.filter);
    const { programs, modalities, programYears, groupOptions } = useGroupNarrowing(
        core,
        value.stageKey,
        value,
        campus.filter,
    );
    const [teachers, setTeachers] = useState<StageTeacher[]>([]);

    // the campus: the one chosen (or the single one)
    useEffect(() => {
        if (value.campusId === campus.filter) return;
        const updated = { ...value, campusId: campus.filter };
        for (const dependent of DEPENDENTS.campusId) updated[dependent] = "";
        onChange(updated);
    }, [campus.filter, value, onChange]);

    // the default year: the latest
    useEffect(() => {
        if (!value.yearKey && years.length > 0) onChange({ ...value, yearKey: years[0].value });
    }, [years, value, onChange]);

    useEffect(() => {
        setTeachers([]);
        if (!value.yearKey || !value.stageKey) return;
        getStageTeachers({
            schoolId: getOrgConfig().schoolId,
            academicYearId: value.yearKey,
            academicStageId: value.stageKey,
        })
            .then(setTeachers)
            .catch(() => setTeachers([]));
    }, [value.yearKey, value.stageKey]);

    const teacherOptions = useMemo(
        () =>
            teachers
                .map((teacher) => ({ value: teacher.person_id, label: teacher.name }))
                .sort((a, b) => a.label.localeCompare(b.label, "es")),
        [teachers],
    );

    const set = (key: keyof ReportFilterState, next: string) => {
        const updated = { ...value, [key]: next };
        for (const dependent of DEPENDENTS[key]) updated[dependent] = "";
        onChange(updated);
    };

    return (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <SelectField
                label="Ciclo"
                value={value.yearKey}
                options={years}
                onChange={(next) => set("yearKey", next)}
                placeholder="Selecciona"
            />
            <CampusField campus={campus} />
            <SelectField
                label="Nivel"
                value={value.stageKey}
                options={stages}
                onChange={(next) => set("stageKey", next)}
                placeholder="Todos"
            />
            {programs.length > 1 && (
                <SelectField
                    label="Programa"
                    value={value.programId}
                    options={programs}
                    onChange={(next) => set("programId", next)}
                    placeholder="Todos"
                />
            )}
            {modalities.length > 1 && (
                <SelectField
                    label="Modalidad"
                    value={value.modalityId}
                    options={modalities}
                    onChange={(next) => set("modalityId", next)}
                    placeholder="Todas"
                />
            )}
            {programYears.length > 1 && (
                <SelectField
                    label="Grado"
                    value={value.programYearKey}
                    options={programYears}
                    onChange={(next) => set("programYearKey", next)}
                    placeholder="Todos"
                />
            )}
            <SelectField
                label="Grupo"
                value={value.groupKey}
                options={groupOptions}
                onChange={(next) => set("groupKey", next)}
                placeholder="Todos"
                disabled={!value.stageKey}
                hint={!value.stageKey ? "Elige el nivel para filtrar por grupo." : undefined}
            />
            <SelectField
                label="Profesor"
                value={value.teacherId}
                options={teacherOptions}
                onChange={(next) => set("teacherId", next)}
                placeholder="Todos"
                disabled={!value.stageKey}
            />
            {value.teacherId && (
                <SelectField
                    label="Como"
                    value={value.teacherRole}
                    options={TEACHER_ROLE_OPTIONS}
                    onChange={(next) => set("teacherRole", next)}
                    placeholder="Cualquier rol"
                />
            )}
        </div>
    );
}
