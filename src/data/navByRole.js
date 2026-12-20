import { NAV } from './nav'

/**
 * Which part of the product a person sees, by role.
 *
 * The audit's finding was that a daily user is handed the whole structure
 * (72 screens in 7 groups) and has to learn the org chart to finish a task.
 * This map keeps the sidebar to the sections a role actually works in, in the
 * order that role works in, and states the screen that role opens first.
 *
 * Rules:
 * - a role only ever narrows what is already in NAV; nothing new is invented;
 * - every route stays reachable by URL — this changes the sidebar, not access,
 *   which is decided by row-level security;
 * - a person with several roles gets the union of their sections, so nobody
 *   loses a screen they are entitled to;
 * - a role that is not in this map sees the full navigation, so an unknown or
 *   future role never ends up with an empty menu.
 */

const EVERYTHING = null

export const ROLE_NAV = {
  // Owner and tenant administrator: the whole product, unchanged.
  'tenant-owner': EVERYTHING,
  'tenant-admin': EVERYTHING,

  // Board and chief executive: the institution, its profitability, its risks and
  // the decisions waiting on them. No data entry, no administration.
  ceo: {
    first: '/executive',
    sections: {
      overview: ['executive', 'performance', 'myWorld', 'sector', 'glossary'],
      intelligence: ['profit', 'branchHealth', 'earlyWarning', 'forecast', 'decision', 'copilot'],
      management: ['actionPlans', 'tasks', 'notifications', 'decisionHistory'],
      reports: ['reports'],
    },
  },

  // Finance: the numbers, the close, the deviation from budget.
  cfo: {
    first: '/finance/rollup',
    sections: {
      overview: ['executive', 'performance', 'myWorld', 'glossary'],
      intelligence: ['profit', 'cost', 'rollup', 'forecast', 'decision', 'benchmarking'],
      operations: ['finReview', 'finApprovals', 'finRecords', 'finLedger', 'finBudgets', 'finReports', 'finAudit', 'finQuality'],
      management: ['actionPlans', 'tasks'],
      reports: ['reports'],
    },
  },

  // Operations: throughput, service, the branches that are behind.
  coo: {
    first: '/branch-health',
    sections: {
      overview: ['executive', 'performance', 'myWorld', 'glossary'],
      intelligence: ['branchHealth', 'earlyWarning', 'benchmarking', 'opportunities', 'decision'],
      management: ['actionPlans', 'tasks', 'notifications'],
      operations: ['procurement', 'collections', 'quality', 'legal'],
      reports: ['reports'],
    },
  },

  // Area manager: their branches against each other, and what is missing.
  'regional-manager': {
    first: '/branch-health',
    sections: {
      overview: ['myWorld', 'performance', 'executive', 'glossary'],
      intelligence: ['branchHealth', 'benchmarking', 'earlyWarning', 'rollup'],
      management: ['actionPlans', 'tasks', 'notifications'],
      operations: ['finReview', 'finReturned', 'finQuality'],
      reports: ['reports'],
    },
  },

  // Branch manager: what to enter, what it should be, what is late.
  'branch-manager': {
    first: '/',
    sections: {
      overview: ['myWorld', 'performance', 'glossary'],
      operations: ['finNew', 'finNewOp', 'finMine', 'finReturned', 'finDocs'],
      management: ['tasks', 'notifications', 'actionPlans'],
      intelligence: ['branchHealth'],
      reports: ['reports'],
    },
  },

  // Analyst: reads and builds, does not approve.
  analyst: {
    first: '/performance',
    sections: {
      overview: ['executive', 'performance', 'myWorld', 'sectorPlaybook', 'glossary'],
      intelligence: ['profit', 'cost', 'benchmarking', 'forecast', 'decisionSim', 'copilot'],
      operations: ['finRecords', 'finOpRecords', 'finQuality', 'finImport', 'finReports'],
      reports: ['reports'],
    },
  },

  // Finance officer: the entry and review cycle is the job.
  'finance-officer': {
    first: '/finance/submissions',
    sections: {
      overview: ['myWorld', 'performance', 'glossary'],
      operations: ['finNew', 'finNewOp', 'finMine', 'finReview', 'finReturned', 'finRecords', 'finDocs', 'finLedger', 'finBudgets'],
      management: ['tasks', 'notifications'],
      reports: ['reports'],
    },
  },

  // Internal audit: evidence, history, governance.
  'internal-auditor': {
    first: '/finance/audit',
    sections: {
      overview: ['myWorld', 'glossary'],
      operations: ['finLedger', 'finAudit', 'finRecords', 'finDocs'],
      access: ['governance', 'roleReview', 'exceptions'],
      reports: ['reports'],
    },
  },

  // Data manager: the pipeline, the definitions, the quality.
  'data-manager': {
    first: '/finance/import',
    sections: {
      overview: ['myWorld', 'performance', 'glossary'],
      operations: ['finImport', 'finQuality', 'finRecords', 'finOpRecords'],
      administration: ['metrics', 'dataQuality', 'sectors', 'branches'],
      reports: ['reports'],
    },
  },

  // IT: the platform and who can reach it.
  'it-admin': {
    first: '/admin/system-health',
    sections: {
      overview: ['myWorld', 'glossary'],
      access: ['members', 'inviteMembers', 'accessSettings', 'exceptions', 'governance'],
      administration: ['adminHome', 'systemHealth', 'users', 'roles', 'permissions', 'aiGateway', 'settings', 'platform'],
    },
  },
}

/** The sections a set of roles sees, in NAV's own order. */
export function navForRoles(roleIds = []) {
  const maps = (roleIds || []).map((id) => ROLE_NAV[id]).filter(Boolean)
  // A role we know nothing about, or an owner, means the full navigation.
  if (!maps.length || maps.some((m) => m === EVERYTHING)) return NAV
  const allowed = new Map()
  for (const map of maps) {
    for (const [sectionId, items] of Object.entries(map.sections || {})) {
      if (!allowed.has(sectionId)) allowed.set(sectionId, new Set())
      for (const item of items) allowed.get(sectionId).add(item)
    }
  }
  return NAV.map((section) => {
    const ids = allowed.get(section.id)
    if (!ids) return null
    return { ...section, items: section.items.filter((item) => ids.has(item.id)) }
  }).filter((section) => section && section.items.length)
}

/** The screen a role opens on, when it names one that exists. */
export function firstScreenForRoles(roleIds = []) {
  for (const id of roleIds || []) {
    const map = ROLE_NAV[id]
    if (map && map.first) return map.first
  }
  return '/'
}
