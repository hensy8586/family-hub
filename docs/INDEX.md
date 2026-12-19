# Family Hub documentation

Start with [current status](PROJECT_STATUS.md). Use the guides below for specific decisions.

| Question | Authoritative location |
| --- | --- |
| What should the household be able to do? | [Product scope and acceptance](PRODUCT_SPEC.md) · [Terminology](../GLOSSARY.md) |
| How does the system fit together? | [Architecture and dependency evaluation](ARCHITECTURE.md) |
| Why choose this design? | [Decision history and template](adr/README.md) |
| What owns each record and operation? | [Data model and ERD](DATA_MODEL.md) · [API and concurrency](API_CONTRACTS.md) |
| How should it feel on each device? | [Design system](DESIGN_SYSTEM.md) · [Browser and verification matrix](TESTING.md) |
| How do we protect and recover data? | [Threat model](SECURITY.md) · [Deployment, costs and restoration](DEPLOYMENT.md) |
| What comes next? | [Milestones](ROADMAP.md) · [Actionable backlog](BACKLOG.md) |
| How do I work here? | [Development guide](DEVELOPMENT.md) · [Codex instructions](../AGENTS.md) · [Skills and MCP](DEVELOPMENT_SKILLS.md) |

Code, schemas and migrations describe physical behavior. Resolve discrepancies against approved requirements and decisions, record the resolution, and update the relevant document and status. Keep superseded decisions for history.
