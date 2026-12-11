import { JsonRoadmapImportSchema, RoadmapImportRowSchema, type RoadmapImportRow } from '@/types/schemas';
import type { Difficulty, Problem, Roadmap, RoadmapCategory, RoadmapProblem } from '@/types/domain';

export interface ImportRowValidationResult {
  rowIndex: number;
  raw: Record<string, unknown>;
  parsed: RoadmapImportRow | null;
  errors: string[];
}

export interface RoadmapImportPreview {
  roadmapName: string;
  roadmapDescription: string;
  validRows: RoadmapImportRow[];
  invalidRows: ImportRowValidationResult[];
  categoriesDetected: string[];
  totalRows: number;
}

export function extractLeetCodeSlug(url: string, fallbackTitle: string): string {
  const match = url.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
  if (match && match[1]) {
    return match[1].toLowerCase();
  }
  return fallbackTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const text = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text) return [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }
  return rows;
}

function splitListField(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    return val
      .split(/[;|]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeDifficulty(val: unknown): string {
  const raw = String(val ?? '').trim().toLowerCase();
  if (raw === 'easy') return 'Easy';
  if (raw === 'medium') return 'Medium';
  if (raw === 'hard') return 'Hard';
  return String(val ?? '');
}

function normalizeRawRow(raw: Record<string, unknown>): Record<string, unknown> {
  return {
    title: raw.title ?? raw.problem ?? raw.name ?? '',
    category: raw.category ?? raw.topic ?? raw.section ?? '',
    difficulty: normalizeDifficulty(raw.difficulty),
    leetcodeUrl: raw.leetcodeUrl ?? raw.leetcode_url ?? raw.url ?? '',
    neetcodeUrl: raw.neetcodeUrl ?? raw.neetcode_url ?? '',
    patterns: splitListField(raw.patterns),
    tags: splitListField(raw.tags),
  };
}

export function previewCsvRoadmapImport(
  csvText: string,
  roadmapName: string,
  roadmapDescription = '',
): RoadmapImportPreview {
  const matrix = parseCsvRows(csvText);
  if (matrix.length < 2) {
    return {
      roadmapName: roadmapName.trim(),
      roadmapDescription: roadmapDescription.trim(),
      validRows: [],
      invalidRows: [
        {
          rowIndex: 0,
          raw: {},
          parsed: null,
          errors: ['CSV must include a header row and at least one problem row.'],
        },
      ],
      categoriesDetected: [],
      totalRows: 0,
    };
  }

  const headers = (matrix[0] ?? []).map((h) => h.trim());
  const dataRows = matrix.slice(1);
  const validRows: RoadmapImportRow[] = [];
  const invalidRows: ImportRowValidationResult[] = [];
  const categorySet = new Set<string>();

  dataRows.forEach((cells, idx) => {
    const rawObj: Record<string, unknown> = {};
    headers.forEach((h, colIdx) => {
      rawObj[h] = cells[colIdx] ?? '';
    });
    const normalized = normalizeRawRow(rawObj);
    const result = RoadmapImportRowSchema.safeParse(normalized);
    if (result.success) {
      validRows.push(result.data);
      categorySet.add(result.data.category);
    } else {
      invalidRows.push({
        rowIndex: idx + 2, // 1-based line number including header
        raw: rawObj,
        parsed: null,
        errors: result.error.errors.map((e) => `${e.path.join('.') || 'row'}: ${e.message}`),
      });
    }
  });

  return {
    roadmapName: roadmapName.trim(),
    roadmapDescription: roadmapDescription.trim(),
    validRows,
    invalidRows,
    categoriesDetected: Array.from(categorySet),
    totalRows: dataRows.length,
  };
}

export function previewJsonRoadmapImport(jsonText: string): RoadmapImportPreview {
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(jsonText);
  } catch {
    return {
      roadmapName: '',
      roadmapDescription: '',
      validRows: [],
      invalidRows: [
        {
          rowIndex: 0,
          raw: {},
          parsed: null,
          errors: ['Invalid JSON syntax. Please verify brackets, quotes, and commas.'],
        },
      ],
      categoriesDetected: [],
      totalRows: 0,
    };
  }

  if (typeof rawJson !== 'object' || rawJson === null) {
    return {
      roadmapName: '',
      roadmapDescription: '',
      validRows: [],
      invalidRows: [
        {
          rowIndex: 0,
          raw: {},
          parsed: null,
          errors: ['JSON root must be an object with name and problems array.'],
        },
      ],
      categoriesDetected: [],
      totalRows: 0,
    };
  }

  const obj = rawJson as Record<string, unknown>;
  const rawProblems = Array.isArray(obj.problems) ? obj.problems : [];
  const normalizedObj = {
    name: typeof obj.name === 'string' ? obj.name : 'Imported Roadmap',
    description: typeof obj.description === 'string' ? obj.description : '',
    problems: rawProblems.map((item) =>
      typeof item === 'object' && item !== null
        ? normalizeRawRow(item as Record<string, unknown>)
        : item,
    ),
  };

  const fullParse = JsonRoadmapImportSchema.safeParse(normalizedObj);
  if (fullParse.success) {
    const categoriesDetected = Array.from(
      new Set(fullParse.data.problems.map((p) => p.category)),
    );
    return {
      roadmapName: fullParse.data.name,
      roadmapDescription: fullParse.data.description,
      validRows: fullParse.data.problems,
      invalidRows: [],
      categoriesDetected,
      totalRows: fullParse.data.problems.length,
    };
  }

  // Row-level validation breakdown for helpful UI preview
  const validRows: RoadmapImportRow[] = [];
  const invalidRows: ImportRowValidationResult[] = [];
  const categorySet = new Set<string>();

  if (rawProblems.length === 0) {
    invalidRows.push({
      rowIndex: 0,
      raw: obj,
      parsed: null,
      errors: ['JSON must contain a non-empty "problems" array.'],
    });
  }

  rawProblems.forEach((item, idx) => {
    const rawRec =
      typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : {};
    const parsed = RoadmapImportRowSchema.safeParse(normalizeRawRow(rawRec));
    if (parsed.success) {
      validRows.push(parsed.data);
      categorySet.add(parsed.data.category);
    } else {
      invalidRows.push({
        rowIndex: idx + 1,
        raw: rawRec,
        parsed: null,
        errors: parsed.error.errors.map((e) => `${e.path.join('.') || 'row'}: ${e.message}`),
      });
    }
  });

  return {
    roadmapName: String(normalizedObj.name),
    roadmapDescription: String(normalizedObj.description),
    validRows,
    invalidRows,
    categoriesDetected: Array.from(categorySet),
    totalRows: rawProblems.length,
  };
}

function escapeCsvCell(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportRoadmapToCsv(
  categories: RoadmapCategory[],
  memberships: RoadmapProblem[],
  problemsMap: Map<string, Problem>,
): string {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const sorted = [...memberships].sort((a, b) => {
    const catA = catMap.get(a.categoryId)?.order ?? 0;
    const catB = catMap.get(b.categoryId)?.order ?? 0;
    if (catA !== catB) return catA - catB;
    return a.order - b.order;
  });

  const header = 'title,category,difficulty,leetcodeUrl,neetcodeUrl,patterns,tags';
  const rows = sorted
    .map((m) => {
      const problem = problemsMap.get(m.problemId);
      const cat = catMap.get(m.categoryId);
      if (!problem || !cat) return null;
      return [
        escapeCsvCell(problem.title),
        escapeCsvCell(cat.name),
        escapeCsvCell(problem.difficulty),
        escapeCsvCell(problem.leetcodeUrl),
        escapeCsvCell(problem.neetcodeUrl ?? ''),
        escapeCsvCell(problem.patterns.join('; ')),
        escapeCsvCell(problem.tags.join('; ')),
      ].join(',');
    })
    .filter((r): r is string => r !== null);

  return [header, ...rows].join('\n');
}

export function exportRoadmapToJson(
  roadmap: Roadmap,
  categories: RoadmapCategory[],
  memberships: RoadmapProblem[],
  problemsMap: Map<string, Problem>,
): string {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const sorted = [...memberships].sort((a, b) => {
    const catA = catMap.get(a.categoryId)?.order ?? 0;
    const catB = catMap.get(b.categoryId)?.order ?? 0;
    if (catA !== catB) return catA - catB;
    return a.order - b.order;
  });

  const problems = sorted
    .map((m) => {
      const problem = problemsMap.get(m.problemId);
      const cat = catMap.get(m.categoryId);
      if (!problem || !cat) return null;
      return {
        title: problem.title,
        category: cat.name,
        difficulty: problem.difficulty as Difficulty,
        leetcodeUrl: problem.leetcodeUrl,
        neetcodeUrl: problem.neetcodeUrl ?? '',
        patterns: problem.patterns,
        tags: problem.tags,
      };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  return JSON.stringify(
    {
      name: roadmap.name,
      description: roadmap.description,
      problems,
    },
    null,
    2,
  );
}
