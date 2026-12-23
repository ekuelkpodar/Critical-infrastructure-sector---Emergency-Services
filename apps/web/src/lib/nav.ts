// Navigation registry. Every entry has the question its page answers. All addresses are sector-relative (see routes.ts).
export type Module = { href: string; title: string; purpose: string; icon: string };
export type NavGroup = { key: string; title: string; blurb: string; modules: Module[] };

export const NAV: NavGroup[] = [
  { key: "explore", title: "Explore", blurb: "Start here: the sector at a glance, on the map and as a network of ideas.", modules: [
    { href: "/overview", title: "National overview", purpose: "What do published numbers say about the sector?", icon: "LayoutDashboard" },
    { href: "/ecosystem", title: "Ecosystem", purpose: "Who does what, and how do the pieces fit?", icon: "Network" },
    { href: "/atlas", title: "State atlas", purpose: "How do published figures differ by state?", icon: "Map" },
    { href: "/comparison", title: "Comparison", purpose: "How do two disciplines, profiles or figures differ?", icon: "Columns" },
    { href: "/graph", title: "Knowledge graph", purpose: "How is one idea connected to another?", icon: "Share2" },
    { href: "/cross-sector", title: "Cross-sector relationships", purpose: "What do emergency services give and receive?", icon: "Waypoints" },
  ]},
  { key: "disciplines", title: "Disciplines", blurb: "The five primary disciplines of the sector.", modules: [
    { href: "/law-enforcement", title: "Law enforcement", purpose: "What does law enforcement do and record?", icon: "Landmark" },
    { href: "/fire-rescue", title: "Fire and rescue", purpose: "What do fire departments do beyond fires?", icon: "Flame" },
    { href: "/emergency-medical-services", title: "Emergency medical services", purpose: "How is EMS organized and counted?", icon: "HeartPulse" },
    { href: "/emergency-management", title: "Emergency management", purpose: "Who coordinates before, during and after?", icon: "ClipboardList" },
    { href: "/public-works", title: "Public works", purpose: "Why is public works part of the sector?", icon: "HardHat" },
  ]},
  { key: "services", title: "Services", blurb: "What people receive, who provides it and what it takes.", modules: [
    { href: "/911", title: "911", purpose: "What happens inside a 911 center?", icon: "Phone" },
    { href: "/communications", title: "Communications", purpose: "How do agencies talk to each other and to the public?", icon: "Radio" },
    { href: "/capabilities", title: "Shared capabilities", purpose: "What do several disciplines do together?", icon: "Layers" },
    { href: "/services", title: "Service catalog", purpose: "Which services exist, and who takes part?", icon: "BookOpen" },
    { href: "/workforce", title: "Workforce roles", purpose: "Who does the work?", icon: "Users" },
    { href: "/organizations", title: "Organizations", purpose: "Which bodies set rules, fund, study or publish?", icon: "Building2" },
    { href: "/equipment", title: "Equipment", purpose: "Which kinds of equipment support the work?", icon: "Truck" },
    { href: "/archetypes", title: "Facility archetypes", purpose: "What does each kind of place do?", icon: "Warehouse" },
    { href: "/technology", title: "Technology", purpose: "Which systems carry the information?", icon: "Cpu" },
    { href: "/logistics", title: "Logistics", purpose: "How are supplies requested, received and issued?", icon: "Package" },
  ]},
  { key: "intelligence", title: "Intelligence", blurb: "Published statistics, each with its source, coverage and limits.", modules: [
    { href: "/statistics", title: "Statistics explorer", purpose: "What is the published trend for a measure?", icon: "BarChart3" },
    { href: "/incident-reporting", title: "Incident reporting", purpose: "How does an event become a statistic?", icon: "FileText" },
    { href: "/funding", title: "Funding", purpose: "Which grants support the sector?", icon: "HandCoins" },
    { href: "/public-spending", title: "Public spending", purpose: "What do state and local governments spend?", icon: "Wallet" },
    { href: "/workforce-trends", title: "Workforce trends", purpose: "How is paid employment changing?", icon: "TrendingUp" },
    { href: "/volunteering", title: "Volunteering", purpose: "What is known, and unknown, about volunteers?", icon: "HeartHandshake" },
    { href: "/preparedness", title: "Preparedness", purpose: "How do communities get ready?", icon: "ListChecks" },
    { href: "/recovery", title: "Recovery", purpose: "What does recovery look like on paper?", icon: "RefreshCw" },
    { href: "/methodology", title: "Methodology", purpose: "How are the figures calculated and checked?", icon: "Calculator" },
  ]},
  { key: "protection", title: "Protection", blurb: "How organizations protect people, records and service.", modules: [
    { href: "/cyber-defense", title: "Cyber controls", purpose: "Which practices protect information and service?", icon: "ShieldCheck" },
    { href: "/privacy", title: "Privacy", purpose: "Who may see which record, and why?", icon: "Lock" },
    { href: "/responder-safety", title: "Responder safety", purpose: "How is the wellbeing of staff supported?", icon: "LifeBuoy" },
    { href: "/facility-safety", title: "Facility safety", purpose: "How are workplaces kept in good order?", icon: "Building" },
    { href: "/continuity", title: "Continuity", purpose: "How does service go on when something fails?", icon: "Activity" },
    { href: "/cases", title: "After-action cases", purpose: "What did official reviews find?", icon: "History" },
    { href: "/regulations", title: "Regulatory library", purpose: "Which rules and standards may apply?", icon: "Scale" },
    { href: "/assessment", title: "Self-assessment", purpose: "Where could our own practice improve?", icon: "ClipboardCheck" },
  ]},
  { key: "practice", title: "Practice", blurb: "Fictional scenarios you can replay, change and print.", modules: [
    { href: "/follow-an-incident", title: "Follow an incident", purpose: "Why can three reports be one incident?", icon: "Route" },
    { href: "/follow-a-request", title: "Follow a request", purpose: "Where did the 100 kits go?", icon: "PackageCheck" },
    { href: "/simulation", title: "Simulation lab", purpose: "What happens if one assumption changes?", icon: "FlaskConical" },
    { href: "/scenario-comparison", title: "Scenario comparison", purpose: "How do a baseline and a change compare?", icon: "GitCompare" },
    { href: "/tabletop", title: "Tabletop exercise", purpose: "What do you do when records disagree?", icon: "MessagesSquare" },
  ]},
  { key: "learn", title: "Learn", blurb: "Courses, terms, research and things to share.", modules: [
    { href: "/academy", title: "Academy", purpose: "Where should I start learning?", icon: "GraduationCap" },
    { href: "/glossary", title: "Glossary", purpose: "What does this term mean?", icon: "BookA" },
    { href: "/research", title: "Research library", purpose: "What has been published?", icon: "Microscope" },
    { href: "/assistant", title: "Assistant", purpose: "Can the Atlas answer my question?", icon: "Bot" },
    { href: "/reports", title: "Collections and reports", purpose: "How do I share what I found?", icon: "Files" },
  ]},
  { key: "evidence", title: "Evidence", blurb: "Where every number and statement comes from.", modules: [
    { href: "/data", title: "Dataset catalog", purpose: "Which datasets are loaded, and in which edition?", icon: "Database" },
    { href: "/sources", title: "Sources", purpose: "Who published the evidence?", icon: "Library" },
    { href: "/definitions", title: "Definitions", purpose: "What exactly is being counted?", icon: "Ruler" },
    { href: "/revisions", title: "Revisions", purpose: "What changed, and when?", icon: "GitCommit" },
    { href: "/coverage", title: "Coverage", purpose: "What is missing?", icon: "Grid" },
    { href: "/downloads", title: "Download center", purpose: "How do I get the data?", icon: "Download" },
  ]},
];

/** Private or restricted pages. They are never listed in search, collections or shared links. */
export const EXTRA_LINKS: Module[] = [
  { href: "/account", title: "Account", purpose: "Sign in, progress and private data", icon: "UserRound" },
  { href: "/admin", title: "Administration", purpose: "Restricted: ingestion, review, publishing and audit", icon: "Settings" },
];
export const ALL_MODULES: Module[] = NAV.flatMap((g) => g.modules);
export const SECTIONS = new Set([...ALL_MODULES, ...EXTRA_LINKS].map((m) => m.href.slice(1)).concat("search", "browse", "collections"));

/** Find the module for a sector-relative path. */
export function findModule(path: string): { group: NavGroup; module: Module } | null {
  for (const group of NAV) for (const module of group.modules) if (path === module.href || path.startsWith(`${module.href}/`)) return { group, module };
  return null;
}
