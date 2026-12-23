# Content seed format

One YAML file per content table (or several files for one table). Shape:

```yaml
table: services            # registry table name
sources: []                # optional extra source registry entries used by this file (see "Sources")
items:
  - slug: emergency-dispatch-coordination
    name: Emergency dispatch coordination
    category: Communications
    disciplines: [law-enforcement, fire-rescue]   # profile tables, capabilities, cases, courses, guidance, regulations
    summary: One or two plain-language sentences answering "what is this and why does it matter?"
    details: {...}         # per table, see below. Values are strings or lists of strings unless stated otherwise
    sources: [cisa-ess-landscape, fema-nims]      # source slugs; at least one, and it must support the text
    related: ["USES technology:computer-aided-dispatch", "GOVERNED_BY regulation:nist-csf-2"]
    last_verified: 2026-12-23
```

`related` entries are `REL prefix:slug`. REL is one of PROVIDES, PARTICIPATES_IN, COORDINATES_WITH, SUPPORTS, DOCUMENTS,
REQUIRES_CATEGORY, FUNDED_BY, MEASURED_BY, GOVERNED_BY, MITIGATED_BY, EVIDENCED_BY, RELATED_TO, TEACHES, EXERCISES, USES.
Read each as "this record REL target". Only the slugs listed in "Slug register" exist; anything else fails the tests.

## Rules
- Plain, specific, original prose. Define jargon on first use. No filler, no hype, no urgency. American spelling. Never copy source text.
- Conceptual and organizational level only: purpose, governance, records, coordination, training administration. **Never**: tactics,
  response procedures, clinical/triage/treatment content, rescue techniques, radio frequencies, configurations, response-time targets,
  staffing prescriptions, real agency weaknesses, attack or bypass methods, personal details, named victims.
- Do not put statistics in prose unless the cited source supports the exact figure; prefer none.
- Do not say all agencies do something; practice varies by state, locality, Tribe and territory. No single national command structure.
- Federal guidance is not automatically a legal requirement. Say which.
- Use they/them or role names; no invented agencies presented as real. Fictional cases are labelled fictional.
- Quote any YAML string containing `: ` or starting with a special character. Validate with `uv run python -c "import yaml,sys;yaml.safe_load(open(sys.argv[1]))" file`.

## `details` by table
- **profiles** (`services`, `workforce_roles`, `equipment_categories`, `technologies`, `archetypes`) - ALL of these keys:
  `purpose` (str), `technical_description` (str), `alternate_terms` [..], `discipline_relationships` (str), `organizational_context` (str),
  `inputs` [..], `outputs` [..], `units` [units of count and what each does NOT mean], `workforce_categories` [..], `governance` (str),
  `lifecycle` [ordered stages "Stage: explanation"], `associated_technologies` [..], `interoperability` (str), `privacy` (str), `safety` (str),
  `resilience` (str), `standards` [names], `lessons` [..], `limits` (str: what this profile does not cover), and `layers`:
  a map with exactly the keys reporting, coordination, delivery, documentation, learning; each a one-sentence string (drives the layered viewer).
- **disciplines** - `mission`, `question` (the question this dashboard answers), `role_map` ["Role group: what it contributes"], `organizational_models` [..],
  `lifecycle` ["Stage: explanation"], `counting_terms` ["Term: meaning, and what it is not"], `workforce` (str), `technology` (str), `dependencies` [..],
  `continuity` [..], `misconceptions` ["Claim -> correction"], `scenario` (str, fictional), `boundaries` (str), `next_step` (str). Also top-level `position: 1..5`.
- **capabilities** - `question`, `purpose`, `how_it_works` [..], `who_takes_part` [..], `key_terms` ["Term: definition"], `coordination`, `records_and_measures`,
  `accessibility_and_equity`, `continuity`, `common_misunderstandings` [..], `boundaries`.
- **concepts** - top-level `kind` (information_product | event_type | response_activity | resource_category | funding_program | jurisdiction_type | organization_type);
  details: `description`, `not_to_be_confused_with`.
- **measure_definitions** - `definition`, `counts` (what one unit is), `does_not_mean`, `clock_or_basis`, `compatible_with` [..], `typical_source`.
- **glossary_terms** - category = topic area; summary = the definition; details: `also_known_as` [..], `context`.
- **security_controls** - category = CSF category; details: `csf_function` (Govern|Identify|Protect|Detect|Respond|Recover), `csf_category` (e.g. "PR.AA"),
  `objective`, `owner_role`, `applicability`, `checklist` [4-6], `evidence` [..], `metric`, `review_interval`, `limits`, `why_it_matters`.
- **guidance_topics** - top-level `module` (responder-safety | facility-safety | continuity | preparedness | recovery | privacy | funding | volunteering | logistics | incident-reporting);
  details: `question`, `overview`, `principles` [..], `roles` [..], `checklist` [..], `records` [..], `measures` [..], `limits`, `next_step`.
- **regulatory_documents** - top-level `issuing_authority, jurisdiction, doc_type` (statute | regulation | grant_condition | model_code | voluntary_standard | guidance | agency_policy),
  `publication_date, revision_date, effective_date` (ISO date or year string, or omit), `legal_status`, `official_url`, `versions: [{label,date,change_summary}]`;
  details: `what_it_covers`, `who_it_may_apply_to`, `what_it_does_not_do`, `relevance` , `key_points` [..], `source_locator`, `uncertainty`, `questions_to_ask` [..].
- **case_studies** - top-level `kind` (historical | fictional), `date` (YYYY-MM-DD, YYYY-MM or YYYY), `case_category`, `investigation_status`, `official_url`,
  `lessons: [{lesson, kind: finding|recommendation|follow_up|teaching_point, evidence_status: verified|reported|editorial}]`;
  details: `chronology` [confirmed], `impacts` [..], `contributing_factors` [as found by the report], `recommended_actions` [..], `verified_follow_up` [or say none verified],
  `unknowns` [..], `source_locator`, `teaching_use`. Fictional cases also: `responsibilities`, `communications`, `preservation`, `restoration_verification`.
- **organizations** - `website, hq_country, org_type`; details: `role`, `level_of_government`, `relationship_to_sector`, `what_it_publishes` [..], `does_not_do`.
- **learning_courses** - top-level `level` (beginner|intermediate|advanced), `track`, `modules: [{slug,title,body:[paragraphs],key_terms:[{term,definition}],see_also:["/route"]}]`,
  `quiz: [{q, options:[4], answer: 0-based index, explain}]` (exactly 5); details: `objective`, `worked_example` {title, steps[], result, caution},
  `diagram` {title, nodes: [labels in order], text_alternative}, `glossary` [term slugs], `duration`, `audience` [..], `not_certification`.
- **assessment_templates** - see the existing file.

## Sources
Use slugs from `../sources.yaml`. To add one: `{slug, name, publisher, url, license, access_method, notes}` in the file-level `sources:` list.
Only add a URL you have checked. `applied-insight-editorial` is for original explanatory text, and `applied-insight-synthetic` for fictional material;
combine the former with at least one external source wherever a factual claim is made.

## Slug register
- discipline: law-enforcement, fire-rescue, emergency-medical-services, emergency-management, public-works
- capability: 911-emergency-communications, accessible-public-information, search-and-rescue, hazardous-materials-governance, volunteer-management, mutual-aid, responder-wellbeing, training-and-credentialing, logistics, continuity, disaster-recovery, interoperability
- service: 911-call-taking, emergency-dispatch-coordination, community-policing-services, police-records-services, victim-support-services, fire-response-services, fire-prevention-education, rescue-services, ems-response-services, ems-transport-services, fire-based-ems, community-paramedicine, emergency-planning, eoc-coordination, public-information-services, disaster-assistance-services, debris-management, access-restoration, fleet-and-facility-support, mutual-aid-coordination
- role: emergency-call-taker, emergency-dispatcher, paramedic, emergency-medical-technician, firefighter, rescue-volunteer, law-enforcement-officer, emergency-manager, records-specialist, public-information-officer, logistics-coordinator, public-works-crew-member
- equipment: response-vehicles, protective-equipment, portable-communications-equipment, ems-supplies-and-equipment, heavy-equipment, backup-power, support-supplies
- technology: computer-aided-dispatch, next-generation-911, geographic-information-systems, radio-interoperability, records-management-systems, electronic-patient-care-reporting, alerting-and-notification-systems, shared-cloud-services, records-retention-systems
- archetype: emergency-communications-center, emergency-operations-center, fire-station, ems-base, law-enforcement-facility, public-works-yard, training-center, logistics-warehouse, volunteer-department, nonprofit-ems-provider, shared-services-authority
- control: see `controls` list below; regulation, case, course, measure, concept, guidance, org likewise
- control: security-governance-charter, risk-register, roles-and-authorities, policy-lifecycle, legal-and-contract-obligations, supplier-assurance, secure-procurement, cloud-shared-responsibility, workforce-security-roles, service-inventory, asset-inventory, data-inventory, dependency-mapping, risk-assessment-cycle, improvement-tracking, identity-lifecycle, multifactor-authentication, least-privilege, privileged-access-review, shared-account-elimination, staff-awareness-training, role-based-training, data-minimization, encryption-of-records, records-integrity-checks, retention-and-disposal, change-management, patch-and-maintenance, secure-configuration-baseline, backup-protection, restore-testing, network-separation-principles, device-stewardship, accessible-communications-assurance, website-content-integrity, log-collection, monitoring-coverage, anomaly-triage, data-quality-monitoring, vendor-event-notification, incident-governance, incident-roles-and-contacts, evidence-preservation, stakeholder-communication, manual-fallback-procedures, service-continuity-plan, recovery-prioritization, records-reconciliation, post-recovery-verification, after-action-corrective-actions, exercise-program
- regulation: nist-csf-2, nist-sp-800-53, nist-sp-800-34, nist-sp-800-61, cisa-cpg, nims-doctrine, ics-forms-guidance, stafford-act, public-assistance-policy-guide, emac, hipaa-privacy-rule, cjis-security-policy, freedom-of-information-act, state-public-records-laws, ada-title-ii-web-rule, section-508, section-504, osha-state-plan-coverage, osha-ppe-standard, nfpa-standards-family, kari-and-ray-baum, cap-ipaws-policy, ng911-fcc-order, cora-continuity-guidance, federal-records-act, uniform-guidance-2-cfr-200, homeland-security-act
- case (fictional): records-service-interruption, inaccessible-information-page, duplicate-mutual-aid-requests, lost-training-archive
- case (historical): september-11-commission-communications, hurricane-katrina-coordination, joplin-tornado-2011, boston-marathon-2013-aar, hurricane-sandy-fema-aar, hurricane-maria-fema-aar, western-washington-911-outage-2014, centurylink-911-outage-2018, navy-yard-2013-aar, east-palestine-derailment-ntsb, i35w-bridge-2007, atlanta-ransomware-audit-2018, camp-fire-2018-review, orlando-2016-review
- course: sector-organization, five-disciplines, volunteer-service, public-works-role, 911-terminology, fire-rescue-reporting, ems-measures, law-enforcement-records, emergency-management-basics, nims-ics-concepts, mutual-aid-accounting, accessible-information, incident-deduplication, geographic-coverage, workforce-and-funding, fire-reporting-transition, privacy-foundations, cyber-governance, responder-wellbeing-basics, continuity-basics, network-science-basics, queue-models, recovery-measures, after-action-learning
- measure: report, call, event, incident, response, agency-participation, personnel, volunteer, full-time-equivalent, ems-activation, patient-encounter, transport, declaration, obligation, outlay, task, recovery-milestone, time-of-receipt, service-completion, administrative-closure
- concept (information_product): incident-record, patient-care-record-aggregate, situation-report, after-action-report, resource-request-form, public-notice, dispatch-event-record; (event_type): severe-weather-event, structure-fire-event, medical-event, infrastructure-disruption, planned-event, hazardous-materials-event; (response_activity): call-intake, coordination-activity, service-delivery, documentation-activity, reconciliation-activity, recovery-activity; (resource_category): personnel-resource, equipment-resource, supply-kit, facility-resource, information-resource; (funding_program): assistance-to-firefighters-grants, safer-grants, emergency-management-performance-grants, homeland-security-grant-program, cops-hiring-program, public-assistance-program, state-911-fees; (jurisdiction_type): federal-government, state-government, local-government, tribal-nation, territory, special-district; (organization_type): career-agency, volunteer-organization, combination-department, hospital-based-provider, private-contractor
- guidance: fatigue-management-principles, mental-health-support-programs, injury-prevention-programs, equipment-stewardship, training-governance, organizational-learning, accessible-workplaces, facility-access-governance, facility-maintenance-assurance, continuity-planning-cycle, essential-functions, alternate-work-arrangements, continuity-testing, preparedness-planning, exercise-design, community-engagement, recovery-coordination, damage-documentation, records-reconciliation-after-disruption, privacy-by-role, public-records-requests, sensitive-information-handling, grant-lifecycle, operating-and-capital-budgets, shared-services-costing, procurement-basics, fleet-lifecycle-costs, volunteer-program-administration, volunteer-recruitment-retention, logistics-tracking, receiving-and-review, report-to-incident-linking, reporting-coverage, nfirs-to-neris-transition
- org: cisa, fema, usfa, nhtsa-oems, nemsis-tac, fbi-cjis, bjs, fcc, firstnet-authority, nist, dol-osha, census-bureau, bls, nena, apco, nemsma, iafc, nvfc, iaem, apwa, emac-nema, iacp
