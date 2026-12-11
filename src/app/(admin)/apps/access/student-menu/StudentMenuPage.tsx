"use client";

import { useEffect, useMemo, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { IAcademicStage } from "@/interfaces/IAcademicStage";
import { AccessModule, Permission, PortalSetting, Role, RolePermission } from "@/interfaces/IAccess";
import { getApiErrorMessage } from "@/lib/apiError";
import { getActiveAcademicStages } from "@/services/academic-stage.service";
import {
    getModules,
    getPermissions,
    getPortalSettings,
    getRole,
    getRoles,
    setRolePermissions,
} from "@/services/access.service";

import { ErrorAlert } from "../../academic/components/FormFields";
import { ToolbarSelect } from "../../academic/components/ToolbarSelect";
import { PermissionPicker } from "../components/PermissionPicker";

type Row = Pick<RolePermission, "position" | "blockable" | "active">;

// The student and relative menus (legacy MenuAlumno / MenuAlumnoNivel):
// which options, in which order, and which a block (phase 2) takes away;
// generally or per stage, as the portal's setting says.
export default function StudentMenuPage() {
    const [roles, setRoles] = useState<Role[]>([]);
    const [roleId, setRoleId] = useState("");
    const [stages, setStages] = useState<IAcademicStage[]>([]);
    const [stageId, setStageId] = useState("");
    const [setting, setSetting] = useState<PortalSetting | null>(null);
    const [permissions, setPermissions] = useState<Permission[]>([]);
    const [modules, setModules] = useState<AccessModule[]>([]);
    const [all, setAll] = useState<RolePermission[]>([]);
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [rows, setRows] = useState<Map<number, Row>>(new Map());
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    useEffect(() => {
        Promise.all([
            getRoles("STUDENT"),
            getPermissions({ portal: "STUDENT" }),
            getModules("STUDENT"),
            getPortalSettings(),
            getActiveAcademicStages().catch(() => []),
        ])
            .then(([r, p, m, s, st]) => {
                setRoles(r);
                setRoleId(r[0] ? String(r[0].id) : "");
                setPermissions(p);
                setModules(m);
                setSetting(s.find((x) => x.portal === "STUDENT") ?? null);
                setStages(st);
            })
            .catch((err) => setError(getApiErrorMessage(err, "No se pudo cargar")))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        if (!roleId) return;
        getRole(Number(roleId))
            .then((role) => setAll(role.permissions))
            .catch((err) => setError(getApiErrorMessage(err, "No se pudo cargar el rol")));
    }, [roleId]);

    // the rows of the scope chosen
    const scope = useMemo(() => all.filter((p) => String(p.academic_stage_id ?? "") === stageId), [all, stageId]);
    useEffect(() => {
        setSelected(new Set(scope.map((p) => p.permission_id)));
        setRows(
            new Map(
                scope.map((p) => [p.permission_id, { position: p.position, blockable: p.blockable, active: p.active }]),
            ),
        );
        setNotice(null);
    }, [scope]);

    const byStage = setting?.menu_mode === "BY_STAGE";
    const stagesWithRows = useMemo(() => new Set(all.map((p) => String(p.academic_stage_id ?? ""))), [all]);

    const row = (id: number): Row => rows.get(id) ?? { position: null, blockable: false, active: true };
    const patch = (id: number, change: Partial<Row>) => setRows(new Map(rows).set(id, { ...row(id), ...change }));

    const copyGeneral = () => {
        const general = all.filter((p) => p.academic_stage_id == null);
        setSelected(new Set(general.map((p) => p.permission_id)));
        setRows(
            new Map(
                general.map((p) => [
                    p.permission_id,
                    { position: p.position, blockable: p.blockable, active: p.active },
                ]),
            ),
        );
    };

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            const role = await setRolePermissions(
                Number(roleId),
                Array.from(selected).map((id) => ({ permission_id: id, ...row(id) })),
                stageId ? Number(stageId) : null,
            );
            setAll(role.permissions);
            setNotice("Guardado");
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo guardar"));
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <LoadingSpinner message="Cargando..." />;

    return (
        <>
            <PageTitle title="Menú de alumnos y familiares" />
            <div className="card bg-base-100 mt-6 shadow-lg">
                <div className="card-body">
                    <div className="mb-3 flex flex-wrap items-end gap-2">
                        <ToolbarSelect
                            label="Para"
                            value={roleId}
                            options={roles.map((r) => ({ value: String(r.id), label: r.name }))}
                            onChange={(v) => v && setRoleId(v)}
                            placeholder="Rol"
                        />
                        <ToolbarSelect
                            label="Nivel"
                            value={stageId}
                            options={stages.map((s) => ({
                                value: String(s.id),
                                label: `${s.description}${stagesWithRows.has(String(s.id)) ? "" : " (usa el general)"}`,
                            }))}
                            onChange={setStageId}
                            placeholder="General (todos los niveles)"
                        />
                        <span className="badge badge-soft badge-info ms-auto">
                            Menú {byStage ? "por nivel" : "general"}
                        </span>
                    </div>
                    {!byStage && stageId && (
                        <div className="alert alert-warning alert-soft mb-3 text-sm">
                            El portal usa el menú general: lo de un nivel se aplica solo si en Configuración eliges “por
                            nivel”.
                        </div>
                    )}
                    {stageId && scope.length === 0 && (
                        <div className="alert alert-soft mb-3 text-sm">
                            Este nivel no tiene menú propio: sus alumnos ven el general.
                            <button className="btn btn-sm" onClick={copyGeneral}>
                                Partir del general
                            </button>
                        </div>
                    )}
                    <ErrorAlert message={error} />
                    <PermissionPicker
                        permissions={permissions}
                        modules={modules}
                        selected={selected}
                        onChange={setSelected}
                        extra={(permission) => (
                            <div className="flex items-center gap-3">
                                <label className="flex items-center gap-1 text-xs">
                                    Orden
                                    <input
                                        type="number"
                                        className="input input-xs w-16"
                                        value={row(permission.id).position ?? ""}
                                        placeholder={String(permission.position)}
                                        onChange={(e) =>
                                            patch(permission.id, {
                                                position: e.target.value === "" ? null : Number(e.target.value),
                                            })
                                        }
                                    />
                                </label>
                                <label
                                    className="flex items-center gap-1 text-xs"
                                    title="Se oculta si el alumno tiene un bloqueo (fase 2)">
                                    <input
                                        type="checkbox"
                                        className="checkbox checkbox-xs"
                                        checked={row(permission.id).blockable}
                                        onChange={(e) => patch(permission.id, { blockable: e.target.checked })}
                                    />
                                    Bloqueable
                                </label>
                                <label className="flex items-center gap-1 text-xs">
                                    <input
                                        type="checkbox"
                                        className="toggle toggle-xs toggle-primary"
                                        checked={row(permission.id).active}
                                        onChange={(e) => patch(permission.id, { active: e.target.checked })}
                                    />
                                    Activo
                                </label>
                            </div>
                        )}
                    />
                    <div className="mt-3 flex items-center justify-end gap-3">
                        {notice && <span className="text-success text-sm">{notice}</span>}
                        <button className="btn btn-primary" onClick={save} disabled={saving || !roleId}>
                            {saving && <span className="loading loading-spinner loading-sm"></span>}
                            Guardar {stageId ? "menú del nivel" : "menú general"}
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
}
