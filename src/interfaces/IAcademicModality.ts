// Academic modalities (core API). Each one belongs to an academic program.
export interface IAcademicModality {
    id: number;
    school_id: number;
    academic_modality_key: string;
    description: string;
    schedule?: string | null;
    status?: string | null;
    academic_program_id: number;
    created?: string;
    modified?: string;
    created_by?: string | null;
    last_modified_by?: string | null;
    /** the campuses (planteles) it is in */
    campus_ids?: number[];
}
