"""Sector configuration used by the API: indicators, discipline dashboards, comparison rules and guided graph paths."""
from __future__ import annotations

import re
from dataclasses import dataclass

BASE_PATH = "/sectors/emergency-services"


@dataclass(frozen=True)
class Indicator:
    id: str
    label: str
    metric: str
    entity: str
    discipline: str | None = None
    prefix: str = ""        # shown before the value, e.g. "Over"
    note: str | None = None


# Six dated indicators on the overview. Each comes from its own source and none is combined with another.
HOME_INDICATORS = (
    Indicator("calls-911", "Calls to 911 reported by states", "reported-911-calls", "call_type:all", prefix="Over", note="A call is not an incident."),
    Indicator("ems-records", "EMS activation records", "ems-activation-records", "discipline:emergency-medical-services", "emergency-medical-services", note="Activations are not patients."),
    Indicator("fires", "Estimated fires", "fires-estimated", "discipline:fire-rescue", "fire-rescue", note="A national estimate, not a count of submitted reports."),
    Indicator("declarations", "Major disaster declarations", "disaster-declarations", "declaration:dr", "emergency-management", note="Distinct declarations, not counties."),
    Indicator("sworn", "Full-time sworn officers", "law-enforcement-sworn-officers", "agency_type:all", "law-enforcement", note="State and local agencies. Latest census edition found."),
    Indicator("highways", "Highway employees (full-time equivalent)", "public-employment-fte", "function:highways", "public-works", note="Mostly routine work. Emergency hours are not reported separately."),
)

# (metric, entity) pairs shown on each discipline dashboard, in order. The first is the headline trend.
DISCIPLINE_METRICS: dict[str, tuple[tuple[str, str], ...]] = {
    "law-enforcement": (("covered-employment", "industry:922120-local"), ("law-enforcement-sworn-officers", "agency_type:all"), ("law-enforcement-full-time-employees", "agency_type:all"),
                        ("law-enforcement-agencies", "agency_type:all"), ("public-employment-fte", "function:police"), ("government-direct-expenditure", "function:police"),
                        ("federal-grant-obligations", "program:cops")),
    "fire-rescue": (("fires-estimated", "discipline:fire-rescue"), ("fire-deaths-estimated", "discipline:fire-rescue"), ("fire-injuries-estimated", "discipline:fire-rescue"),
                    ("public-employment-fte", "function:fire"), ("government-direct-expenditure", "function:fire"), ("federal-grant-obligations", "program:afg"),
                    ("federal-grant-obligations", "program:safer")),
    "emergency-medical-services": (("ems-activation-records", "discipline:emergency-medical-services"), ("ems-reporting-agencies", "discipline:emergency-medical-services"),
                                   ("covered-employment", "industry:621910-private"), ("covered-employment", "industry:621910-local"), ("average-annual-pay", "industry:621910-private")),
    "emergency-management": (("disaster-declarations", "declaration:dr"), ("disaster-declarations", "declaration:em"), ("disaster-declarations", "declaration:fm"),
                             ("declaration-area-associations", "declaration:all"), ("public-assistance-obligated", "program:public-assistance"), ("federal-grant-obligations", "program:empg")),
    "public-works": (("public-employment-fte", "function:highways"), ("public-employment-fte", "function:sewerage"), ("public-employment-fte", "function:solid-waste"),
                     ("government-direct-expenditure", "function:highways"), ("government-direct-expenditure", "function:sewerage"), ("government-direct-expenditure", "function:solid-waste")),
}
DISCIPLINE_GAPS: dict[str, str] = {
    "law-enforcement": "No current national census of agency staffing was found after data year 2018. Crime statistics are not shown because offenses do not measure emergency workload.",
    "fire-rescue": "Volunteer firefighters are not in any employment series here. No public NERIS totals were found, so calendar year 2026 has no fire figure.",
    "emergency-medical-services": "Volunteer, fire-based and hospital-based EMS staff are not separated in these series. State totals of EMS activations are not in the public report used here.",
    "emergency-management": "There is no national count of emergency management staff in the loaded sources. Declarations show federal action, not local workload.",
    "public-works": "No source separates emergency work from routine public works. Every figure covers the whole function.",
}

# Points where a series changes its reporting system. Growth is never calculated across a break.
SERIES_BREAKS: dict[str, dict] = {
    metric: {"at": "2026", "label": "NFIRS ends, NERIS begins",
             "explanation": "NFIRS stops accepting incidents from calendar year 2026. NERIS defines its fields differently, and no published crosswalk was found. The Atlas shows no NFIRS value for 2026 and does not calculate change across the break."}
    for metric in ("fires-estimated", "fire-deaths-estimated", "fire-injuries-estimated", "fire-dollar-loss-estimated", "fire-department-response-share")
}
# Metrics whose reporters change between periods, with the metric that counts them.
REPORTER_METRIC = {"ems-activation-records": "ems-reporting-agencies"}

# Counts that can be divided by residents of the same area and year. Dollars are allowed; averages and shares are not.
PER_CAPITA: dict[str, int] = {
    "disaster-declarations": 1_000_000, "law-enforcement-sworn-officers": 100_000, "law-enforcement-full-time-employees": 100_000, "public-employment-fte": 10_000,
    "public-employment-headcount": 10_000, "covered-employment": 10_000, "government-direct-expenditure": 1, "federal-grant-obligations": 1, "public-assistance-obligated": 1,
}

# Controls listed on every discipline page. They apply to the whole sector, not to one discipline.
CONTINUITY_CONTROLS = ("service-continuity-plan", "manual-fallback-procedures", "restore-testing", "dependency-mapping", "records-integrity-checks", "data-quality-monitoring", "multifactor-authentication")

# Counts whose published national total is the sum of the areas, so an area's share of the total is meaningful.
SHARE_METRICS = tuple(PER_CAPITA) + ("covered-establishments", "declaration-area-associations", "law-enforcement-agencies", "resident-population")

GUIDED_PATHS = [
    {"slug": "report-to-reconciliation", "title": "From a report to a clean record", "description": "How a 911 report becomes an incident record, and how data quality checks and reconciliation keep it right.",
     "keys": ["measure:report", "concept:call-intake", "concept:incident-record", "guidance:report-to-incident-linking", "control:data-quality-monitoring", "concept:reconciliation-activity", "guidance:records-reconciliation-after-disruption"]},
    {"slug": "fire-based-ems", "title": "One crew, two disciplines", "description": "Fire-based EMS belongs to two disciplines. Follow it to the activation it records and to the definition that keeps the count honest.",
     "keys": ["service:fire-based-ems", "discipline:fire-rescue", "discipline:emergency-medical-services", "measure:ems-activation", "measure:patient-encounter", "technology:electronic-patient-care-reporting"]},
    {"slug": "restoration-and-aid", "title": "Restoring access", "description": "Public works restores access, asks partners for help and documents the work.",
     "keys": ["discipline:public-works", "service:access-restoration", "capability:mutual-aid", "service:mutual-aid-coordination", "concept:resource-request-form", "concept:documentation-activity", "guidance:damage-documentation"]},
    {"slug": "outage-to-continuity", "title": "Learning from an outage", "description": "From a published 911 outage investigation to the continuity practices it points to.",
     "keys": ["case:centurylink-911-outage-2018", "capability:911-emergency-communications", "control:manual-fallback-procedures", "control:service-continuity-plan", "regulation:nist-sp-800-34", "course:continuity-basics"]},
]

_SECTIONS = ("overview|ecosystem|atlas|comparison|graph|cross-sector|law-enforcement|fire-rescue|emergency-medical-services|emergency-management|public-works|911|capabilities|services|workforce|"
             "organizations|equipment|archetypes|technology|logistics|incident-reporting|statistics|funding|public-spending|workforce-trends|volunteering|preparedness|recovery|methodology|"
             "cyber-defense|privacy|responder-safety|facility-safety|continuity|cases|regulations|follow-an-incident|follow-a-request|simulation|scenario-comparison|tabletop|academy|glossary|research|"
             "communications|data|sources|definitions|revisions|coverage|downloads")
# Only public application routes can be placed in a collection. Private areas are left out by construction.
PUBLIC_PATH = re.compile(rf"^/({_SECTIONS})(/[A-Za-z0-9\-]+)*(\?[A-Za-z0-9\-_=&%:.,+]*)?$")
