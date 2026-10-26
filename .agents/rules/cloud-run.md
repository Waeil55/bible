---
name: cloud-run-deployment-rules
description: Mandatory cost control and safety rules when deploying or configuring Google Cloud Run services
trigger: always_on
---

# Google Cloud Run Safety Rules

Whenever deploying or configuring Cloud Run:
- **Minimum instances**: `0` (`--min-instances=0`). Never set greater than 0 so no idle charges occur.
- **Maximum instances**: `1` or `2` (`--max-instances=2`) to guard against traffic spikes or loops spinning up unneeded containers.
- **Billing**: Request-based (CPU allocated only during request processing, $0 when nobody is using it).
