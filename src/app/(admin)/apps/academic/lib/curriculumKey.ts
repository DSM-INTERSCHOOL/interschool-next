// A course's curriculum key as course-graph stores it: a number for the
// numeric keys of the existing data ("5" -> 5), the text for the others
// ("MKT26"), so both kinds keep matching their curriculum.
export const courseCurriculumId = (curriculumId: string | number | null | undefined): number | string | null => {
    if (curriculumId == null || String(curriculumId).trim() === "") return null;
    const key = String(curriculumId).trim();
    return /^\d+$/.test(key) ? Number(key) : key;
};
