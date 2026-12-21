import { CoursePage } from "@/interfaces/IAcademicCatalog";
import {
    CurriculumSubjectCreate,
    CurriculumSubjectRead,
    CurriculumSubjectRelationData,
    CurriculumSubjectUpdate,
    RelationshipPayload,
} from "@/interfaces/ICurriculumSubject";

import courseApi from "./courseApi";

interface CurriculumArgs {
    schoolId: string | number | null;
    curriculumId: string;
}

interface SubjectArgs extends CurriculumArgs {
    subjectId: string;
}

interface ChildArgs extends SubjectArgs {
    childSubjectId: string;
}

const subjectsPath = (schoolId: CurriculumArgs["schoolId"], curriculumId: string) =>
    `/${schoolId}/curriculums/${encodeURIComponent(curriculumId)}/subjects`;

const subjectPath = ({ schoolId, curriculumId, subjectId }: SubjectArgs) =>
    `${subjectsPath(schoolId, curriculumId)}/${encodeURIComponent(subjectId)}`;

const childPath = (args: ChildArgs) => `${subjectPath(args)}/children/${encodeURIComponent(args.childSubjectId)}`;

// The API pages over every node (roots and children alike) and nests each
// node's children under it, so the screen loads the whole curriculum at
// once and builds the tree itself.
const ALL = 5000;

export const getAllCurriculumSubjects = async ({
    schoolId,
    curriculumId,
}: CurriculumArgs): Promise<CurriculumSubjectRead[]> => {
    const response = await courseApi.get<CoursePage<CurriculumSubjectRead>>(subjectsPath(schoolId, curriculumId), {
        params: { page: 1, per_page: ALL, merge_curriculumSubjects: true, include_leaves: true },
    });
    return response.data.data;
};

export const getCurriculumSubject = async (args: SubjectArgs): Promise<CurriculumSubjectRead> => {
    const response = await courseApi.get<CurriculumSubjectRead>(subjectPath(args));
    return response.data;
};

export const createCurriculumSubject = async ({
    schoolId,
    curriculumId,
    dto,
}: CurriculumArgs & { dto: CurriculumSubjectCreate }): Promise<CurriculumSubjectRead> => {
    const response = await courseApi.post<CurriculumSubjectRead>(subjectsPath(schoolId, curriculumId), dto);
    return response.data;
};

export const updateCurriculumSubject = async ({
    dto,
    propagate = false,
    ...args
}: SubjectArgs & { dto: CurriculumSubjectUpdate; propagate?: boolean }): Promise<CurriculumSubjectRead> => {
    const response = await courseApi.patch<CurriculumSubjectRead>(subjectPath(args), dto, { params: { propagate } });
    return response.data;
};

// propagate=true also deletes the whole sub-tree below the subject.
export const deleteCurriculumSubject = async ({
    propagate = false,
    ...args
}: SubjectArgs & { propagate?: boolean }): Promise<void> => {
    await courseApi.delete(subjectPath(args), { params: { propagate } });
};

// ---- Parent → child associations -------------------------------------

// force_create_child adds the child subject to the curriculum (copying the
// parent's grade, area and classification) when it isn't there yet.
export const associateChildSubject = async ({
    payload,
    ...args
}: ChildArgs & { payload: RelationshipPayload }): Promise<CurriculumSubjectRelationData> => {
    const response = await courseApi.post<CurriculumSubjectRelationData>(childPath(args), payload, {
        params: { force_create_child: true },
    });
    return response.data;
};

export const updateChildRelationship = async ({
    payload,
    ...args
}: ChildArgs & { payload: RelationshipPayload }): Promise<CurriculumSubjectRelationData> => {
    const response = await courseApi.patch<CurriculumSubjectRelationData>(childPath(args), payload);
    return response.data;
};

// propagate=true also detaches the child's own children.
export const disassociateChildSubject = async ({
    propagate = false,
    ...args
}: ChildArgs & { propagate?: boolean }): Promise<void> => {
    await courseApi.delete(childPath(args), { params: { propagate } });
};
