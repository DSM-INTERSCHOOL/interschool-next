"use client";

import { useEffect, useState } from "react";

import { subjectTypeLabel } from "../../subjects/constants";
import { GradeCapture } from "../hooks/useGradeCapture";
import { SheetNode, descendants } from "../lib/sheet";

interface CourseTreePanelProps {
    capture: GradeCapture;
}

// The sheet's course and its sub-courses (records are columns, not nodes),
// to move around the tree. Each node shows how many students have a grade.
export function CourseTreePanel({ capture }: CourseTreePanelProps) {
    const { tree, current, path, navigate, modeOf, ignoredBy, progressOf, dirtyCourses, students } = capture;
    const [expanded, setExpanded] = useState<Set<string>>(new Set());

    // The path to the current course stays open.
    useEffect(() => {
        setExpanded((prev) => {
            const next = new Set(prev);
            path.forEach((node) => next.add(node.course.course_id));
            return next;
        });
    }, [path]);

    if (!tree) return null;

    const toggle = (id: string) =>
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const hasChanges = (node: SheetNode) =>
        [node, ...descendants(node)].some((item) => dirtyCourses.has(item.course.course_id));

    const renderNode = (node: SheetNode) => {
        const id = node.course.course_id;
        const isOpen = expanded.has(id);
        const isCurrent = current?.course.course_id === id;
        const hasBelow = node.children.length > 0 || node.records.length > 0;
        const mode = modeOf(node);
        const ignored = !!ignoredBy(node);
        const graded = progressOf(node);
        // Courses created before types were stored may have none.
        const type = node.course.subject_type;
        return (
            <li key={id}>
                <div
                    className={`flex items-center gap-1 rounded-md pr-2 ${isCurrent ? "bg-primary/10 text-primary" : "hover:bg-base-200"}`}
                    style={{ paddingLeft: `${node.depth * 0.9}rem` }}>
                    {node.children.length > 0 ? (
                        <button
                            type="button"
                            className="btn btn-ghost btn-xs btn-square shrink-0"
                            onClick={() => toggle(id)}
                            aria-expanded={isOpen}
                            title={isOpen ? "Contraer" : "Expandir"}>
                            <span
                                className={`iconify size-4 ${isOpen ? "lucide--chevron-down" : "lucide--chevron-right"}`}></span>
                        </button>
                    ) : (
                        <span className="inline-block w-6 shrink-0"></span>
                    )}
                    <button
                        type="button"
                        className={`min-w-0 flex-1 truncate py-1.5 text-left text-sm ${ignored ? "text-base-content/40" : ""}`}
                        onClick={() => navigate(id)}
                        title={`${node.course.subject_id ? `${node.course.subject_id} · ` : ""}${node.course.name}${
                            type ? ` · ${subjectTypeLabel(type)}` : ""
                        }`}>
                        {node.course.subject_id && (
                            <span className="text-base-content/50 mr-1.5 font-mono text-xs">
                                {node.course.subject_id}
                            </span>
                        )}
                        {node.course.name}
                    </button>
                    {type && (
                        <span className="badge badge-ghost badge-xs shrink-0 whitespace-nowrap" title="Tipo de curso">
                            {subjectTypeLabel(type)}
                        </span>
                    )}
                    {hasChanges(node) && (
                        <span
                            className="bg-warning inline-block size-2 shrink-0 rounded-full"
                            title="Sin guardar"></span>
                    )}
                    {hasBelow && (
                        <span
                            className={`iconify size-3.5 shrink-0 ${mode === "direct" ? "lucide--pencil text-info" : "lucide--sigma text-base-content/50"}`}
                            title={mode === "direct" ? "Captura directa" : "Se calcula de sus sub-cursos"}></span>
                    )}
                    <span
                        className={`shrink-0 font-mono text-xs ${graded === students.length && students.length > 0 ? "text-success" : "text-base-content/50"}`}
                        title="Alumnos con calificación">
                        {graded}/{students.length}
                    </span>
                </div>
                {isOpen && node.children.length > 0 && <ul>{node.children.map(renderNode)}</ul>}
            </li>
        );
    };

    return (
        <nav aria-label="Árbol del curso">
            <ul className="space-y-0.5">{renderNode(tree.root)}</ul>
        </nav>
    );
}
