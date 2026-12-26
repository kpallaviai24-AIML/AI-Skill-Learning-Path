import { getRelationships, getSkills, saveRelationships, saveSkills } from '../store.ts';
import type {
  ExtractionMatch,
  GraphAnalysisResult,
  RelationshipStatus,
  Skill,
  SkillRelationship,
} from '../types.ts';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'are', 'was', 'were',
  'will', 'have', 'has', 'had', 'not', 'but', 'can', 'all', 'any', 'use', 'using',
  'such', 'when', 'where', 'how', 'who', 'what', 'their', 'other', 'about', 'more',
]);

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9/\s-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(input: string): string[] {
  return normalizeText(input)
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

export function listSkills(filters?: { domain?: string; category?: string; search?: string }): Skill[] {
  let skills = getSkills();
  if (filters?.domain && filters.domain !== 'All') {
    skills = skills.filter((s) => s.domain === filters.domain);
  }
  if (filters?.category && filters.category !== 'All') {
    skills = skills.filter((s) => s.category === filters.category);
  }
  if (filters?.search && filters.search.trim().length > 0) {
    const q = filters.search.trim().toLowerCase();
    skills = skills.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.aliases.some((a) => a.toLowerCase().includes(q)) ||
        s.relatedOccupations.some((o) => o.toLowerCase().includes(q)),
    );
  }
  return skills;
}

export function createOrUpdateSkill(input: {
  id?: string;
  name: string;
  domain: string;
  category: string;
  description: string;
  sourceDataset?: string;
  aliases?: string[];
  relatedOccupations?: string[];
}): { skill?: Skill; created?: boolean; error?: string } {
  const name = input.name.trim();
  const domain = input.domain.trim();
  const category = input.category.trim();
  const description = input.description.trim();
  if (!name || !domain || !category || !description) {
    return { error: 'Skill name, domain, category, and description are required.' };
  }

  const slug = (input.id?.trim() || name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug) {
    return { error: 'Skill ID could not be derived.' };
  }

  const skills = getSkills();
  const idx = skills.findIndex((s) => s.id === slug);
  const record: Skill = {
    id: slug,
    name,
    domain,
    category,
    sourceDataset: input.sourceDataset?.trim() || 'Administrator Curated Knowledge Base',
    description,
    aliases: (input.aliases || []).map((a) => a.trim()).filter(Boolean),
    relatedOccupations: (input.relatedOccupations || []).map((o) => o.trim()).filter(Boolean),
  };

  if (idx >= 0) {
    skills[idx] = record;
    saveSkills(skills);
    return { skill: record, created: false };
  }

  skills.push(record);
  saveSkills(skills);
  return { skill: record, created: true };
}

export function getSkillDetail(skillId: string): {
  skill: Skill;
  approvedPrerequisites: Skill[];
  approvedDependents: Skill[];
  pendingRelationships: SkillRelationship[];
} | null {
  const skills = getSkills();
  const skillMap = new Map(skills.map((s) => [s.id, s]));
  const skill = skillMap.get(skillId);
  if (!skill) return null;

  const relationships = getRelationships();
  const approvedPrerequisites = relationships
    .filter((r) => r.status === 'approved' && r.targetId === skillId)
    .map((r) => skillMap.get(r.sourceId))
    .filter((s): s is Skill => Boolean(s));

  const approvedDependents = relationships
    .filter((r) => r.status === 'approved' && r.sourceId === skillId)
    .map((r) => skillMap.get(r.targetId))
    .filter((s): s is Skill => Boolean(s));

  const pendingRelationships = relationships.filter(
    (r) => r.status === 'pending' && (r.sourceId === skillId || r.targetId === skillId),
  );

  return {
    skill,
    approvedPrerequisites,
    approvedDependents,
    pendingRelationships,
  };
}

export function extractSkillsFromText(text: string): {
  inputLength: number;
  matches: ExtractionMatch[];
  uniqueSkillsCount: number;
} {
  const skills = getSkills();
  const lowerText = text.toLowerCase();
  const inputTokens = new Set(tokenize(text));
  const matches: ExtractionMatch[] = [];

  for (const skill of skills) {
    // 1. Exact skill name match
    const nameLower = skill.name.toLowerCase();
    const exactIdx = lowerText.indexOf(nameLower);
    if (exactIdx !== -1) {
      matches.push({
        skillId: skill.id,
        skillName: skill.name,
        category: skill.category,
        sourceDataset: skill.sourceDataset,
        matchedPhrase: text.slice(exactIdx, exactIdx + skill.name.length),
        matchType: 'exact',
        confidence: 0.98,
        startIndex: exactIdx,
        endIndex: exactIdx + skill.name.length,
      });
      continue;
    }

    // 2. Alias phrase match
    let matchedAlias: { alias: string; idx: number } | null = null;
    for (const alias of skill.aliases) {
      const aliasIdx = lowerText.indexOf(alias.toLowerCase());
      if (aliasIdx !== -1) {
        matchedAlias = { alias, idx: aliasIdx };
        break;
      }
    }
    if (matchedAlias) {
      matches.push({
        skillId: skill.id,
        skillName: skill.name,
        category: skill.category,
        sourceDataset: skill.sourceDataset,
        matchedPhrase: text.slice(matchedAlias.idx, matchedAlias.idx + matchedAlias.alias.length),
        matchType: 'alias',
        confidence: 0.89,
        startIndex: matchedAlias.idx,
        endIndex: matchedAlias.idx + matchedAlias.alias.length,
      });
      continue;
    }

    // 3. Domain token overlap with skill name + description + aliases
    const skillCorpusTokens = new Set([
      ...tokenize(skill.name),
      ...tokenize(skill.description),
      ...skill.aliases.flatMap((a) => tokenize(a)),
    ]);
    const overlapTokens = [...inputTokens].filter((t) => skillCorpusTokens.has(t));
    if (overlapTokens.length >= 2) {
      const confidence = Number(
        Math.min(0.84, 0.45 + overlapTokens.length * 0.08).toFixed(2),
      );
      const firstToken = overlapTokens[0];
      const firstIdx = lowerText.indexOf(firstToken);
      matches.push({
        skillId: skill.id,
        skillName: skill.name,
        category: skill.category,
        sourceDataset: skill.sourceDataset,
        matchedPhrase: overlapTokens.slice(0, 4).join(', '),
        matchType: 'phrase_overlap',
        confidence,
        startIndex: Math.max(0, firstIdx),
        endIndex: Math.max(0, firstIdx + firstToken.length),
      });
    }
  }

  matches.sort((a, b) => b.confidence - a.confidence);
  return {
    inputLength: text.length,
    matches,
    uniqueSkillsCount: new Set(matches.map((m) => m.skillId)).size,
  };
}

export function analyzeDependencyGraph(domainFilter?: string): {
  nodes: Array<
    Skill & {
      inDegree: number;
      outDegree: number;
      role: 'Foundational' | 'Intermediate' | 'Advanced' | 'Isolated';
    }
  >;
  approvedEdges: SkillRelationship[];
  pendingEdges: SkillRelationship[];
  rejectedEdges: SkillRelationship[];
  analysis: GraphAnalysisResult;
} {
  const allSkills = getSkills();
  const skills =
    domainFilter && domainFilter !== 'All'
      ? allSkills.filter((s) => s.domain === domainFilter)
      : allSkills;
  const skillMap = new Map(skills.map((s) => [s.id, s]));

  const allRelationships = getRelationships();
  const scopedRelationships = allRelationships.filter(
    (r) => skillMap.has(r.sourceId) && skillMap.has(r.targetId),
  );

  const approvedEdges = scopedRelationships.filter((r) => r.status === 'approved');
  const pendingEdges = scopedRelationships.filter((r) => r.status === 'pending');
  const rejectedEdges = scopedRelationships.filter((r) => r.status === 'rejected');

  const adj = new Map<string, string[]>();
  const inDeg = new Map<string, number>();
  const outDeg = new Map<string, number>();

  for (const s of skills) {
    adj.set(s.id, []);
    inDeg.set(s.id, 0);
    outDeg.set(s.id, 0);
  }

  for (const edge of approvedEdges) {
    adj.get(edge.sourceId)!.push(edge.targetId);
    inDeg.set(edge.targetId, (inDeg.get(edge.targetId) || 0) + 1);
    outDeg.set(edge.sourceId, (outDeg.get(edge.sourceId) || 0) + 1);
  }

  // DFS 3-color cycle detection
  const color = new Map<string, 0 | 1 | 2>(skills.map((s) => [s.id, 0]));
  const parent = new Map<string, string | null>();
  let cyclePath: string[] = [];

  function dfs(nodeId: string): boolean {
    color.set(nodeId, 1);
    for (const neighbor of adj.get(nodeId) || []) {
      const state = color.get(neighbor);
      if (state === 1) {
        const path: string[] = [neighbor, nodeId];
        let curr = parent.get(nodeId) || null;
        while (curr && curr !== neighbor) {
          path.push(curr);
          curr = parent.get(curr) || null;
        }
        path.push(neighbor);
        cyclePath = path.reverse().map((id) => skillMap.get(id)?.name || id);
        return true;
      }
      if (state === 0) {
        parent.set(neighbor, nodeId);
        if (dfs(neighbor)) return true;
      }
    }
    color.set(nodeId, 2);
    return false;
  }

  let cycleDetected = false;
  for (const s of skills) {
    if (color.get(s.id) === 0) {
      if (dfs(s.id)) {
        cycleDetected = true;
        break;
      }
    }
  }

  // Kahn's topological sort when DAG is valid
  const topologicalOrder: Array<{ id: string; name: string; domain: string }> = [];
  if (!cycleDetected) {
    const tempIn = new Map(inDeg);
    const queue = skills
      .filter((s) => (tempIn.get(s.id) || 0) === 0)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((s) => s.id);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const skill = skillMap.get(curr)!;
      topologicalOrder.push({ id: skill.id, name: skill.name, domain: skill.domain });
      for (const next of adj.get(curr) || []) {
        const nextDeg = (tempIn.get(next) || 0) - 1;
        tempIn.set(next, nextDeg);
        if (nextDeg === 0) {
          queue.push(next);
          queue.sort((a, b) => (skillMap.get(a)?.name || '').localeCompare(skillMap.get(b)?.name || ''));
        }
      }
    }
  }

  const nodes = skills.map((s) => {
    const ind = inDeg.get(s.id) || 0;
    const outd = outDeg.get(s.id) || 0;
    let role: 'Foundational' | 'Intermediate' | 'Advanced' | 'Isolated' = 'Intermediate';
    if (ind === 0 && outd === 0) role = 'Isolated';
    else if (ind === 0 && outd > 0) role = 'Foundational';
    else if (outd === 0 && ind > 0) role = 'Advanced';
    return { ...s, inDegree: ind, outDegree: outd, role };
  });

  const foundationalSkills = nodes
    .filter((n) => n.role === 'Foundational')
    .map((n) => ({ id: n.id, name: n.name, domain: n.domain }));
  const advancedSkills = nodes
    .filter((n) => n.role === 'Advanced')
    .map((n) => ({ id: n.id, name: n.name, domain: n.domain }));
  const isolatedNodes = nodes
    .filter((n) => n.role === 'Isolated')
    .map((n) => ({ id: n.id, name: n.name, domain: n.domain }));

  return {
    nodes,
    approvedEdges,
    pendingEdges,
    rejectedEdges,
    analysis: {
      totalNodes: nodes.length,
      totalApprovedEdges: approvedEdges.length,
      totalPendingEdges: pendingEdges.length,
      foundationalSkills,
      advancedSkills,
      isolatedNodes,
      isValidDag: !cycleDetected,
      cycleDetected,
      cyclePath,
      topologicalOrder,
      methodologyNote:
        'Only human-approved prerequisite edges (Prerequisite -> Dependent) participate in DAG validation and topological ordering. Foundational/advanced classification reflects structural position, not absolute cognitive difficulty.',
    },
  };
}

export function updateRelationshipStatus(
  relationshipId: string,
  status: RelationshipStatus,
): { updated: SkillRelationship; analysis: GraphAnalysisResult } | null {
  const relationships = getRelationships();
  const idx = relationships.findIndex((r) => r.id === relationshipId);
  if (idx === -1) return null;

  relationships[idx] = { ...relationships[idx], status };
  saveRelationships(relationships);
  const { analysis } = analyzeDependencyGraph();
  return { updated: relationships[idx], analysis };
}

export function createProposedRelationship(input: {
  sourceId: string;
  targetId: string;
  evidence: string;
}): { created?: SkillRelationship; error?: string } {
  const skills = getSkills();
  const skillIds = new Set(skills.map((s) => s.id));
  if (!skillIds.has(input.sourceId) || !skillIds.has(input.targetId)) {
    return { error: 'Both source and target skill IDs must exist in the knowledge base.' };
  }
  if (input.sourceId === input.targetId) {
    return { error: 'A skill cannot be a prerequisite of itself.' };
  }
  const relationships = getRelationships();
  const duplicate = relationships.find(
    (r) => r.sourceId === input.sourceId && r.targetId === input.targetId,
  );
  if (duplicate) {
    return { error: 'This prerequisite relationship already exists in the registry.' };
  }

  const created: SkillRelationship = {
    id: `rel_user_${Date.now()}`,
    sourceId: input.sourceId,
    targetId: input.targetId,
    status: 'pending',
    evidence: input.evidence.trim() || 'User-proposed dependency awaiting review.',
    sourceDataset: 'Human-in-the-Loop Submission',
    confidence: 0.75,
  };
  relationships.push(created);
  saveRelationships(relationships);
  return { created };
}
