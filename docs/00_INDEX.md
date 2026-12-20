# SHAAJ Extended · Express Documentation

**Project** SHAAJ Extended · **Backend** Express.js on Node.js · **Owner** Nirob · **Version** 1.0

## Document Map

| # | File | Phase | Fill when | Status |
| --- | --- | --- | --- | --- |
| 01 | [01_project_overview.md](01_project_overview.md) | Planning | Scope review | Draft |
| 02 | [02_feature_list.md](02_feature_list.md) | Planning | Release planning | Draft |
| 03 | [03_user_roles_and_flows.md](03_user_roles_and_flows.md) | Planning | Before access design | Draft |
| 04 | [04_tech_stack_decisions.md](04_tech_stack_decisions.md) | Planning | Before installing dependencies | Draft |
| 05 | [05_wireframe_spec.md](05_wireframe_spec.md) | Design | Before page development | Draft |
| 06 | [06_database_schema.md](06_database_schema.md) | Design | Before migrations | Draft |
| 07 | [07_api_documentation.md](07_api_documentation.md) | Design | Before client integration | Draft |
| 08 | [08_system_architecture.md](08_system_architecture.md) | Design | Before service wiring | Draft |
| 09 | [09_folder_structure.md](09_folder_structure.md) | Design | Workspace setup | Draft |
| 10 | [10_task_board_roadmap.md](10_task_board_roadmap.md) | Build | Sprint planning | Draft |
| 11 | [11_README_template.md](11_README_template.md) | Build | Repository setup | Draft |
| 12 | [12_security_note.md](12_security_note.md) | Build | Before authentication and payments | Draft |
| 13 | [13_deployment_guide.md](13_deployment_guide.md) | Finish | Before staging | Draft |
| 14 | [14_test_plan.md](14_test_plan.md) | Finish | Before feature sign-off | Draft |
| 15 | [15_changelog_and_license.md](15_changelog_and_license.md) | Finish | Each release | Draft |
| 16 | [16_backend_delivery_audit.md](16_backend_delivery_audit.md) | Build | Delivered backend audit | Recorded |

[Architecture decisions](adr/README.md)

## Dependency Order

01 → 02 → 03 → 04 → 05 and 06 → 07 → 08 → 09 → 10 → 11 and 12 → 13 → 14 → 15

Review security during design and prepare tests alongside each requirement.

## Conventions

- Dates use YYYY-MM-DD. APIs return UTC timestamps. Store reports use Asia/Dhaka.
- F identifies a feature, R a requirement, P a page, T a task, TC a test and ADR a decision.
- Design contracts describe intended behavior. The backend audit tracks delivered implementation and remaining verification. Keep real credentials outside the repository.

## Glossary

| Term | Meaning |
| --- | --- |
| MVP | First release of the Extended store |
| SKU | One sellable size and color combination |
| COD | Cash on delivery |
| IPN | Server notification from a payment provider |
| RTO | Undelivered parcel returned to origin |
| BDT | Bangladeshi taka, with 100 paisa per taka |
