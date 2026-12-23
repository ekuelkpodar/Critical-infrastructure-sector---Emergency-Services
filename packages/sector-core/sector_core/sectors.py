"""The 16 U.S. critical infrastructure sectors and the per-sector configuration object.

Adding a sector to the platform means: add a SectorConfig, add seed files under data/seeds/<sector>/,
and (optionally) sector-specific adapters. Models, API routers and UI shells are shared.
"""
from __future__ import annotations

from dataclasses import dataclass

# (slug, name, Sector Risk Management Agency) as listed by CISA.
SECTORS: list[tuple[str, str, str]] = [
    ("chemical", "Chemical", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("commercial-facilities", "Commercial Facilities", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("communications", "Communications", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("critical-manufacturing", "Critical Manufacturing", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("dams", "Dams", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("defense-industrial-base", "Defense Industrial Base", "Department of Defense"),
    ("emergency-services", "Emergency Services", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("energy", "Energy", "Department of Energy"),
    ("financial-services", "Financial Services", "Department of the Treasury"),
    ("food-and-agriculture", "Food and Agriculture", "Department of Agriculture and Department of Health and Human Services"),
    ("government-services-and-facilities", "Government Services and Facilities", "General Services Administration and Federal Protective Service (DHS)"),
    ("healthcare-and-public-health", "Healthcare and Public Health", "Department of Health and Human Services"),
    ("information-technology", "Information Technology", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("nuclear", "Nuclear Reactors, Materials, and Waste", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("transportation-systems", "Transportation Systems", "Department of Homeland Security and Department of Transportation"),
    ("water-and-wastewater", "Water and Wastewater Systems", "Environmental Protection Agency"),
]


@dataclass(frozen=True)
class SectorConfig:
    slug: str
    name: str
    number: int
    classification_roots: tuple[str, ...]   # roots in the statistical classification (NAICS)
    description: str


EMERGENCY_SERVICES = SectorConfig(
    slug="emergency-services",
    name="Emergency Services",
    number=7,
    classification_roots=("922120", "922160", "621910"),
    description=(
        "The Emergency Services Sector is the community of people, organizations and systems that prevent, prepare for, "
        "respond to and help communities recover from emergencies. It is described through five disciplines: law enforcement, "
        "fire and rescue services, emergency medical services, emergency management and public works. Most of the work is "
        "organized locally, by career and volunteer staff in public, nonprofit and private organizations; there is no single "
        "national command structure."
    ),
)

SECTOR_CONFIGS: dict[str, SectorConfig] = {EMERGENCY_SERVICES.slug: EMERGENCY_SERVICES}

# Explicit aliases for identifiers that may appear in older links. An alias resolves to the canonical slug and never
# creates a second record. "07" and "sector-07" come from the project sequence number.
SECTOR_ALIASES: dict[str, str] = {"07": "emergency-services", "7": "emergency-services", "sector-07": "emergency-services",
                                  "emergency_services": "emergency-services", "ess": "emergency-services"}


def resolve_sector(identifier: str) -> str | None:
    """Canonical slug for an identifier, or None when the sector is unknown (callers must reject it)."""
    key = identifier.strip().lower()
    key = SECTOR_ALIASES.get(key, key)
    return key if any(key == slug for slug, _, _ in SECTORS) else None
