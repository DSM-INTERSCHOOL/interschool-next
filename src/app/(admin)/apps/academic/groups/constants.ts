export const GROUPS_PATH = "/apps/academic/groups";
export const ENROLLMENTS_PATH = "/apps/academic/enrollments";

const query = (params: Record<string, string | undefined>) => {
    const search = new URLSearchParams(
        Object.entries(params).filter((entry): entry is [string, string] => !!entry[1]),
    ).toString();
    return search ? `?${search}` : "";
};

// Group keys can contain spaces ("MG1 PF").
export const groupCoursesPath = (groupKey: string, academicYearId?: string) =>
    `${GROUPS_PATH}/${encodeURIComponent(groupKey)}${query({ year: academicYearId })}`;

export const groupEnrollmentsPath = (params: { groupKey?: string; stageKey?: string; academicYearId?: string }) =>
    `${ENROLLMENTS_PATH}${query({ year: params.academicYearId, stage: params.stageKey, group: params.groupKey })}`;

// Which block each student of a course takes (or, for a block, the course
// each of its students takes it for).
export const BLOCKS_PATH = "/apps/academic/blocks";
export const blockLinksPath = (courseId: string) => `${BLOCKS_PATH}/${encodeURIComponent(courseId)}`;
