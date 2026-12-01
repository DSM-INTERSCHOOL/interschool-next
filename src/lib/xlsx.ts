// A minimal .xlsx writer and reader, without dependencies.
//
// Writing: one workbook with plain sheets (inline strings and numbers), a
// fixed set of cell styles, merged cells, frozen panes, column widths, data
// validations, hidden sheets and sheet protection (only the "input" cells
// can be changed). The zip is stored (not compressed).
//
// Reading: the cell values (as text) of every sheet of a workbook saved by
// Excel, LibreOffice or Google Sheets (deflated zips, shared strings).

// ----------------------------------------------------------------- types

export type XlsxStyle =
    | "default"
    | "title" // bold, large
    | "muted" // grey text
    | "header" // bold on a tinted fill, bordered, centred
    | "key" // small grey italic on a tinted fill, bordered, centred
    | "input" // bordered, centred: a cell to fill in
    | "inputText" // bordered, left aligned: a text cell to fill in
    | "calculated" // grey on grey, bordered, centred: not to be filled in
    | "cell"; // bordered

export interface XlsxCell {
    value: string | number | null;
    style?: XlsxStyle;
}

export interface XlsxValidation {
    type: "decimal" | "whole" | "list";
    operator?: "between" | "greaterThanOrEqual"; // not for a list
    formula1: number | string; // a list: its values, e.g. '"A,B,C"'
    formula2?: number;
    range: string; // e.g. "D8:D40"
    error: string;
}

export interface XlsxSheet {
    name: string;
    rows: (XlsxCell | null)[][];
    widths?: number[]; // per column, in characters
    merges?: string[]; // e.g. "D5:F5"
    frozen?: { rows: number; cols: number };
    validations?: XlsxValidation[];
    // "very": can't be shown from the spreadsheet's menus.
    hidden?: boolean | "very";
    // Locks every cell but the "input" ones (no password: it guards against
    // accidental changes; it can be turned off from the spreadsheet).
    protect?: boolean;
}

// --------------------------------------------------------------- helpers

export const columnName = (index: number) => {
    // 0 -> A, 25 -> Z, 26 -> AA
    let name = "";
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
    return name;
};

export const cellRef = (row: number, col: number) => `${columnName(col)}${row + 1}`;

export const columnIndex = (letters: string) =>
    [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1;

const escapeXml = (text: string) =>
    text
        // characters not allowed in XML 1.0
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

// ------------------------------------------------------------------- zip

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();

const crc32 = (data: Uint8Array) => {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
};

const zip = (files: { name: string; content: string }[]): Blob => {
    const encoder = new TextEncoder();
    const parts: Uint8Array[] = [];
    const central: Uint8Array[] = [];
    let offset = 0;
    files.forEach(({ name, content }) => {
        const nameBytes = encoder.encode(name);
        const data = encoder.encode(content);
        const crc = crc32(data);

        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true); // version needed
        local.setUint16(6, 0x0800, true); // UTF-8 names
        local.setUint16(8, 0, true); // stored
        local.setUint16(10, 0, true); // time
        local.setUint16(12, 0x21, true); // date: 1980-01-01
        local.setUint32(14, crc, true);
        local.setUint32(18, data.length, true);
        local.setUint32(22, data.length, true);
        local.setUint16(26, nameBytes.length, true);
        local.setUint16(28, 0, true);

        const entry = new DataView(new ArrayBuffer(46));
        entry.setUint32(0, 0x02014b50, true);
        entry.setUint16(4, 20, true); // version made by
        entry.setUint16(6, 20, true);
        entry.setUint16(8, 0x0800, true);
        entry.setUint16(10, 0, true);
        entry.setUint16(12, 0, true);
        entry.setUint16(14, 0x21, true);
        entry.setUint32(16, crc, true);
        entry.setUint32(20, data.length, true);
        entry.setUint32(24, data.length, true);
        entry.setUint16(28, nameBytes.length, true);
        entry.setUint32(42, offset, true);

        parts.push(new Uint8Array(local.buffer), nameBytes, data);
        central.push(new Uint8Array(entry.buffer), nameBytes);
        offset += 30 + nameBytes.length + data.length;
    });
    const centralSize = central.reduce((size, part) => size + part.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
};

const inflate = async (data: Uint8Array) => {
    const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
};

const unzip = async (buffer: ArrayBuffer): Promise<Map<string, string>> => {
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    let end = -1;
    for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i--) {
        if (view.getUint32(i, true) === 0x06054b50) {
            end = i;
            break;
        }
    }
    if (end < 0) throw new Error("not a zip");
    const count = view.getUint16(end + 10, true);
    let pointer = view.getUint32(end + 16, true);
    const decoder = new TextDecoder();
    const files = new Map<string, string>();
    for (let i = 0; i < count; i++) {
        if (view.getUint32(pointer, true) !== 0x02014b50) throw new Error("bad zip directory");
        const method = view.getUint16(pointer + 10, true);
        const size = view.getUint32(pointer + 20, true);
        const nameLength = view.getUint16(pointer + 28, true);
        const extraLength = view.getUint16(pointer + 30, true);
        const commentLength = view.getUint16(pointer + 32, true);
        const localOffset = view.getUint32(pointer + 42, true);
        const name = decoder.decode(bytes.subarray(pointer + 46, pointer + 46 + nameLength));
        pointer += 46 + nameLength + extraLength + commentLength;
        if (!name.endsWith(".xml") && !name.endsWith(".rels")) continue;

        const start =
            localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
        const raw = bytes.subarray(start, start + size);
        if (method === 0) files.set(name, decoder.decode(raw));
        else if (method === 8) files.set(name, decoder.decode(await inflate(raw)));
    }
    return files;
};

// ---------------------------------------------------------------- writer

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const NS_R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const STYLE_INDEX: Record<XlsxStyle, number> = {
    default: 0,
    title: 1,
    muted: 2,
    header: 3,
    key: 4,
    input: 5,
    inputText: 6,
    calculated: 7,
    cell: 8,
};

const STYLES_XML =
    XML_HEAD +
    `<styleSheet ${NS}>` +
    '<fonts count="5">' +
    '<font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="14"/><name val="Calibri"/></font>' +
    '<font><i/><sz val="9"/><color rgb="FF808080"/><name val="Calibri"/></font>' +
    '<font><sz val="11"/><color rgb="FF6B6B6B"/><name val="Calibri"/></font>' +
    "</fonts>" +
    '<fills count="4">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEDEDED"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE3ECF7"/><bgColor indexed="64"/></patternFill></fill>' +
    "</fills>" +
    '<borders count="2">' +
    "<border><left/><right/><top/><bottom/><diagonal/></border>" +
    '<border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right>' +
    '<top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border>' +
    "</borders>" +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="9">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1" applyProtection="1"><alignment horizontal="center"/><protection locked="0"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1" applyProtection="1"><alignment horizontal="left"/><protection locked="0"/></xf>' +
    '<xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>' +
    "</cellXfs>" +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    "</styleSheet>";

const cellXml = (cell: XlsxCell, ref: string) => {
    const style = cell.style && cell.style !== "default" ? ` s="${STYLE_INDEX[cell.style]}"` : "";
    if (cell.value === null || cell.value === "") return style ? `<c r="${ref}"${style}/>` : "";
    if (typeof cell.value === "number" && Number.isFinite(cell.value))
        return `<c r="${ref}"${style}><v>${cell.value}</v></c>`;
    return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(cell.value))}</t></is></c>`;
};

const sheetXml = (sheet: XlsxSheet) => {
    const frozen = sheet.frozen
        ? `<pane${sheet.frozen.cols ? ` xSplit="${sheet.frozen.cols}"` : ""}${sheet.frozen.rows ? ` ySplit="${sheet.frozen.rows}"` : ""}` +
          ` topLeftCell="${cellRef(sheet.frozen.rows, sheet.frozen.cols)}" activePane="bottomRight" state="frozen"/>` +
          '<selection pane="bottomRight"/>'
        : "";
    const cols = sheet.widths?.length
        ? "<cols>" +
          sheet.widths
              .map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`)
              .join("") +
          "</cols>"
        : "";
    const rows = sheet.rows
        .map((row, r) => {
            const cells = row.map((cell, c) => (cell ? cellXml(cell, cellRef(r, c)) : "")).join("");
            return cells ? `<row r="${r + 1}">${cells}</row>` : "";
        })
        .join("");
    const merges = sheet.merges?.length
        ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>`
        : "";
    const validations = sheet.validations?.length
        ? `<dataValidations count="${sheet.validations.length}">` +
          sheet.validations
              .map(
                  (v) =>
                      `<dataValidation type="${v.type}"${v.operator ? ` operator="${v.operator}"` : ""} allowBlank="1" showErrorMessage="1"` +
                      ` errorTitle="Valor no válido" error="${escapeXml(v.error)}" sqref="${v.range}">` +
                      `<formula1>${escapeXml(String(v.formula1))}</formula1>` +
                      (v.formula2 !== undefined ? `<formula2>${v.formula2}</formula2>` : "") +
                      "</dataValidation>",
              )
              .join("") +
          "</dataValidations>"
        : "";
    return (
        XML_HEAD +
        `<worksheet ${NS} ${NS_R}>` +
        `<sheetViews><sheetView workbookViewId="0">${frozen}</sheetView></sheetViews>` +
        '<sheetFormatPr defaultRowHeight="15"/>' +
        cols +
        `<sheetData>${rows}</sheetData>` +
        // Allowed while protected: selecting, resizing columns and rows.
        (sheet.protect
            ? '<sheetProtection sheet="1" objects="1" scenarios="1" formatColumns="0" formatRows="0"/>'
            : "") +
        merges +
        validations +
        "</worksheet>"
    );
};

export const writeXlsx = (sheets: XlsxSheet[]): Blob => {
    const sheetEntries = sheets
        .map(
            (sheet, i) =>
                `<sheet name="${escapeXml(sheet.name)}" sheetId="${i + 1}"${sheet.hidden === "very" ? ' state="veryHidden"' : sheet.hidden ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`,
        )
        .join("");
    const files = [
        {
            name: "[Content_Types].xml",
            content:
                XML_HEAD +
                '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
                '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
                '<Default Extension="xml" ContentType="application/xml"/>' +
                '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
                '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
                sheets
                    .map(
                        (_, i) =>
                            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
                    )
                    .join("") +
                "</Types>",
        },
        {
            name: "_rels/.rels",
            content:
                XML_HEAD +
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
                "</Relationships>",
        },
        {
            name: "xl/workbook.xml",
            content:
                XML_HEAD +
                `<workbook ${NS} ${NS_R}><bookViews><workbookView activeTab="0"/></bookViews>` +
                `<sheets>${sheetEntries}</sheets></workbook>`,
        },
        {
            name: "xl/_rels/workbook.xml.rels",
            content:
                XML_HEAD +
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
                sheets
                    .map(
                        (_, i) =>
                            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
                    )
                    .join("") +
                `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
                "</Relationships>",
        },
        { name: "xl/styles.xml", content: STYLES_XML },
        ...sheets.map((sheet, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, content: sheetXml(sheet) })),
    ];
    return zip(files);
};

// ---------------------------------------------------------------- reader

// A sheet read back: rows of cell texts ("" when empty), 0-based.
export type XlsxGrid = string[][];

const parseXml = (text: string) => new DOMParser().parseFromString(text, "application/xml");

const elements = (node: Document | Element, name: string) => Array.from(node.getElementsByTagNameNS("*", name));

// The text of a rich or plain string: every <t> below it, joined.
const stringText = (node: Element) =>
    elements(node, "t")
        .map((t) => t.textContent ?? "")
        .join("");

const resolveTarget = (target: string) => (target.startsWith("/") ? target.slice(1) : `xl/${target}`);

// Every sheet of the workbook, by name (hidden ones included).
export const readXlsx = async (buffer: ArrayBuffer): Promise<Map<string, XlsxGrid>> => {
    const files = await unzip(buffer);
    const workbook = files.get("xl/workbook.xml");
    if (!workbook) throw new Error("not a workbook");

    const targets = new Map<string, string>();
    const rels = files.get("xl/_rels/workbook.xml.rels");
    if (rels)
        elements(parseXml(rels), "Relationship").forEach((rel) =>
            targets.set(rel.getAttribute("Id") ?? "", resolveTarget(rel.getAttribute("Target") ?? "")),
        );

    const shared = files.has("xl/sharedStrings.xml")
        ? elements(parseXml(files.get("xl/sharedStrings.xml")!), "si").map(stringText)
        : [];

    const sheets = new Map<string, XlsxGrid>();
    elements(parseXml(workbook), "sheet").forEach((sheet, i) => {
        const relId =
            sheet.getAttribute("r:id") ??
            sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ??
            "";
        const xml = files.get(targets.get(relId) ?? `xl/worksheets/sheet${i + 1}.xml`);
        if (!xml) return;
        const grid: XlsxGrid = [];
        elements(parseXml(xml), "row").forEach((row, rowPosition) => {
            const rowIndex = Number(row.getAttribute("r") ?? rowPosition + 1) - 1;
            const cells: string[] = grid[rowIndex] ?? [];
            elements(row, "c").forEach((cell, cellPosition) => {
                const ref = cell.getAttribute("r");
                const col = ref ? columnIndex(ref.replace(/\d+$/, "")) : cellPosition;
                const type = cell.getAttribute("t");
                const v = elements(cell, "v")[0]?.textContent ?? "";
                let value: string;
                if (type === "s") value = shared[Number(v)] ?? "";
                else if (type === "inlineStr")
                    value = elements(cell, "is")[0] ? stringText(elements(cell, "is")[0]) : "";
                else value = v; // numbers, booleans, formula results ("str")
                cells[col] = value;
            });
            grid[rowIndex] = Array.from(cells, (value) => value ?? "");
        });
        sheets.set(
            sheet.getAttribute("name") ?? `Hoja${i + 1}`,
            Array.from(grid, (row) => row ?? []),
        );
    });
    return sheets;
};
