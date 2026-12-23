"""Registry describing each content table: its model, knowledge-graph prefix/type and public route.

The loader, API, graph, search index, collections and web routes are all driven by this registry. A new *kind* of
content is one entry here plus one YAML file. Routes are relative to the sector base path (/sectors/emergency-services).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from . import models as m

GUIDANCE_ROUTES = {
    "responder-safety": "/responder-safety", "facility-safety": "/facility-safety", "continuity": "/continuity",
    "preparedness": "/preparedness", "recovery": "/recovery", "privacy": "/privacy", "funding": "/funding",
    "volunteering": "/volunteering", "logistics": "/logistics", "incident-reporting": "/incident-reporting",
}
CONCEPT_NODE_TYPES = {
    "information_product": "InformationProduct", "event_type": "EventType", "response_activity": "ResponseActivity",
    "resource_category": "ResourceCategory", "funding_program": "FundingProgram", "jurisdiction_type": "JurisdictionType",
    "organization_type": "OrganizationType",
}


@dataclass(frozen=True)
class ContentType:
    table: str
    model: type
    prefix: str
    node_type: str          # knowledge-graph entity type
    label: str              # human label (singular)
    route: str              # public route template, {slug} substituted
    columns: tuple[str, ...] = ()        # top-level YAML fields stored as real columns
    extras: tuple[str, ...] = ()         # top-level YAML fields stored in `extra`
    children: tuple[str, ...] = field(default=())  # nested collections handled by the loader

    def route_for(self, record: Any) -> str:
        if self.table == "guidance_topics":
            return f"{GUIDANCE_ROUTES.get(record.module, '/continuity')}/{record.slug}"
        return self.route.format(slug=record.slug)

    def node_type_for(self, record: Any) -> str:
        if self.table == "concepts":
            return CONCEPT_NODE_TYPES.get(record.kind, "InformationProduct")
        return self.node_type


CONTENT_TYPES: dict[str, ContentType] = {c.table: c for c in [
    ContentType("disciplines", m.Discipline, "discipline", "Discipline", "Discipline", "/{slug}", columns=("position",)),
    ContentType("capabilities", m.Capability, "capability", "Capability", "Shared capability", "/capabilities/{slug}"),
    ContentType("services", m.Service, "service", "Service", "Service", "/services/{slug}"),
    ContentType("workforce_roles", m.WorkforceRole, "role", "WorkforceRole", "Workforce role", "/workforce/{slug}"),
    ContentType("equipment_categories", m.EquipmentCategory, "equipment", "EquipmentCategory", "Equipment category", "/equipment/{slug}"),
    ContentType("technologies", m.Technology, "technology", "TechnologyClass", "Technology", "/technology/{slug}"),
    ContentType("archetypes", m.Archetype, "archetype", "FacilityArchetype", "Facility or organization archetype", "/archetypes/{slug}"),
    ContentType("organizations", m.Organization, "org", "OrganizationType", "Organization", "/organizations/{slug}",
                columns=("website", "hq_country", "org_type"), extras=("parent",)),
    ContentType("concepts", m.Concept, "concept", "InformationProduct", "Concept", "/ecosystem?concept={slug}", columns=("kind",)),
    ContentType("measure_definitions", m.MeasureDefinition, "measure", "MetricDefinition", "Measure definition", "/definitions?measure={slug}"),
    ContentType("glossary_terms", m.GlossaryTerm, "term", "Lesson", "Glossary term", "/glossary?term={slug}"),
    ContentType("security_controls", m.SecurityControl, "control", "Control", "Control", "/cyber-defense/{slug}"),
    ContentType("guidance_topics", m.GuidanceTopic, "guidance", "Capability", "Guidance topic", "/continuity/{slug}", columns=("module",)),
    ContentType("regulatory_documents", m.RegulatoryDocument, "regulation", "Standard", "Regulation or standard", "/regulations/{slug}",
                columns=("issuing_authority", "jurisdiction", "doc_type", "publication_date", "revision_date", "effective_date", "legal_status", "official_url"),
                children=("versions",)),
    ContentType("case_studies", m.CaseStudy, "case", "CaseStudy", "Case study", "/cases/{slug}",
                columns=("kind", "date", "case_category", "investigation_status", "official_url"), children=("lessons",)),
    ContentType("learning_courses", m.LearningCourse, "course", "Lesson", "Course", "/academy/{slug}",
                columns=("level", "track"), children=("modules", "quiz")),
    ContentType("simulation_models", m.SimulationModel, "simulation", "Exercise", "Simulation model", "/simulation?model={slug}"),
    ContentType("exercises", m.Exercise, "exercise", "Exercise", "Tabletop exercise", "/tabletop"),
    ContentType("assessment_templates", m.AssessmentTemplate, "assessment", "Exercise", "Assessment template", "/assessment"),
]}
# Content types whose records may belong to one or more disciplines (loaded into discipline_memberships).
PROFILE_TABLES = ("services", "workforce_roles", "equipment_categories", "technologies", "archetypes")
MEMBER_TABLES = PROFILE_TABLES + ("capabilities", "organizations", "case_studies", "learning_courses", "guidance_topics", "regulatory_documents")

PREFIX_TO_TYPE: dict[str, ContentType] = {c.prefix: c for c in CONTENT_TYPES.values()}

REL_TYPES = (
    "BELONGS_TO", "PROVIDES", "PARTICIPATES_IN", "COORDINATES_WITH", "SUPPORTS", "DOCUMENTS", "REQUIRES_CATEGORY", "FUNDED_BY",
    "MEASURED_BY", "GOVERNED_BY", "MITIGATED_BY", "EVIDENCED_BY", "RELATED_TO", "TEACHES", "EXERCISES", "USES", "EXCHANGES_WITH", "EDITION_OF",
)

ENTITY_TYPES = (
    "Sector", "Discipline", "Capability", "Service", "OrganizationType", "WorkforceRole", "FacilityArchetype", "EquipmentCategory",
    "TechnologyClass", "InformationProduct", "EventType", "ResponseActivity", "ResourceCategory", "FundingProgram", "JurisdictionType",
    "MetricDefinition", "Observation", "DatasetEdition", "Evidence", "Control", "Standard", "CaseStudy", "Exercise", "Lesson",
)


def parse_related(entry: str) -> tuple[str, str]:
    """'GOVERNED_BY regulation:nist-csf-2' -> ('GOVERNED_BY', 'regulation:nist-csf-2')."""
    parts = entry.strip().split(None, 1)
    if len(parts) == 2 and parts[0] in REL_TYPES:
        return parts[0], parts[1].strip()
    return "RELATED_TO", entry.strip()
