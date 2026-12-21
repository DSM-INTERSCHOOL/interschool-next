"use client";

import { useEffect, useMemo, useState } from "react";

import { AcademicReportFilters } from "@/interfaces/IAcademicReport";
import { StageTeacher } from "@/interfaces/ITerm";
import { getOrgConfig } from "@/lib/orgConfig";
import { getStageTeachers } from "@/services/term.service";

import { CampusField } from "../../../components/CampusField";
import { SelectField } from "../../../components/FormFields";
import { GroupNarrowingFields } from "../../../components/GroupNarrowingFields";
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
    // the teacher filter (not in a concentrado: every subject of the group)
    withTeacher?: boolean;
    // the stage must be chosen (no "all the stages": a report of one stage)
    stageRequired?: boolean;
}

export function ReportFilterBar({ value, onChange, core, withTeacher = true, stageRequired = false }: Props) {
    // the reports are also of past years
    const { years, defaultYear, onYearChange } = useAcademicYearOptions({ includePast: true, keep: value.yearKey });
    const campus = useCampusSelection();
    const { stages } = useAcademicOptions(campus.filter);
    const { programs, modalities, programYears, gradeAsk, groupOptions } = useGroupNarrowing(
        core,
        value.stageKey,
        value,
        campus.filter,
        (taken) => onChange({ ...value, ...taken }),
    );
    const [teachers, setTeachers] = useState<StageTeacher[]>([]);

    // the campus: the one chosen (or the single one); when the stage says
    // it, the stage's (and the filters below it stay)
    const campusId = campus.byStage ? campus.campusOfStage(value.stageKey) : campus.filter;
    useEffect(() => {
        if (value.campusId === campusId) return;
        const updated = { ...value, campusId };
        if (!campus.byStage) for (const dependent of DEPENDENTS.campusId) updated[dependent] = "";
        onChange(updated);
    }, [campusId, campus.byStage, value, onChange]);

    // the default year: the current one (see lib/academicYears)
    useEffect(() => {
        if (!value.yearKey && defaultYear) onChange({ ...value, yearKey: defaultYear });
    }, [defaultYear, value, onChange]);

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
                onChange={onYearChange((next) => set("yearKey", next))}
                placeholder="Selecciona"
            />
            <CampusField campus={campus} />
            <SelectField
                label="Nivel"
                value={value.stageKey}
                options={stages}
                onChange={(next) => set("stageKey", next)}
                placeholder={stageRequired ? "Selecciona" : "Todos"}
                hint={stageRequired && !value.stageKey ? "Elige el nivel del reporte." : undefined}
            />
            <GroupNarrowingFields
                values={value}
                programs={programs}
                modalities={modalities}
                programYears={programYears}
                onChange={set}
                gradeAsk={gradeAsk}
            />
            <SelectField
                label="Grupo"
                value={value.groupKey}
                options={groupOptions}
                onChange={(next) => set("groupKey", next)}
                placeholder="Todos"
                disabled={!value.stageKey}
                hint={!value.stageKey ? "Elige el nivel para filtrar por grupo." : undefined}
            />
            {withTeacher && (
                <SelectField
                    label="Profesor"
                    value={value.teacherId}
                    options={teacherOptions}
                    onChange={(next) => set("teacherId", next)}
                    placeholder="Todos"
                    disabled={!value.stageKey}
                />
            )}
            {withTeacher && value.teacherId && (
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
